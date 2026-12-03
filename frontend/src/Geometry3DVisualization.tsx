import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { Geometry3DVisualization } from './visualizations'

const HEIGHT = 340
const COLORS = {
  surface: 0x6658c4,
  edge: 0x292643,
  grid: 0xbab7c9,
  sphere: 0x7b6ed6,
}

function createShape(spec: Geometry3DVisualization): THREE.BufferGeometry {
  const width = spec.width ?? 3
  const height = spec.height ?? 3
  const depth = spec.depth ?? 3
  const radius = spec.radius ?? Math.min(width, height, depth) / 2

  switch (spec.shape) {
    case 'cube':
      return new THREE.BoxGeometry(height, height, height)
    case 'cuboid':
    case 'box':
      return new THREE.BoxGeometry(width, height, depth)
    case 'pyramid':
      return new THREE.ConeGeometry(Math.max(width, depth) / 2, height, 4)
    case 'prism': {
      const prismWidth = width
      const prismDepth = depth
      const prismHeight = height
      const geometry = new THREE.BufferGeometry()
      const halfWidth = prismWidth / 2
      const halfDepth = prismDepth / 2
      const halfHeight = prismHeight / 2
      const vertices = new Float32Array([
        -halfWidth, -halfHeight, -halfDepth,
        halfWidth, -halfHeight, -halfDepth,
        0, halfHeight, -halfDepth,
        -halfWidth, -halfHeight, halfDepth,
        halfWidth, -halfHeight, halfDepth,
        0, halfHeight, halfDepth,
      ])
      geometry.setAttribute('position', new THREE.BufferAttribute(vertices, 3))
      geometry.setIndex([
        0, 2, 1, 3, 4, 5,
        0, 1, 4, 0, 4, 3,
        1, 2, 5, 1, 5, 4,
        2, 0, 3, 2, 3, 5,
      ])
      geometry.computeVertexNormals()
      return geometry
    }
    case 'cone':
      return new THREE.ConeGeometry(radius, height, 32)
    case 'cylinder':
      return new THREE.CylinderGeometry(radius, radius, height, 32)
    case 'sphere':
      return new THREE.SphereGeometry(radius, 32, 20)
  }
}

function getErrorMessage(caught: unknown): string {
  return caught instanceof Error
    ? `Không thể dựng hình 3D: ${caught.message}`
    : 'Không thể dựng hình 3D từ dữ liệu này.'
}

function Geometry3DVisualization({ spec }: { spec: Geometry3DVisualization }) {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    let renderer: THREE.WebGLRenderer | null = null
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
      })
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
      renderer.setSize(container.clientWidth, HEIGHT)
      renderer.outputColorSpace = THREE.SRGBColorSpace
      renderer.domElement.setAttribute('aria-hidden', 'true')
      container.replaceChildren(renderer.domElement)

      const scene = new THREE.Scene()
      scene.background = new THREE.Color(0xfafafd)

      const camera = new THREE.PerspectiveCamera(
        35,
        container.clientWidth / HEIGHT,
        0.1,
        100,
      )
      camera.position.set(6, 5, 7)

      const controls = new OrbitControls(camera, renderer.domElement)
      controls.enableDamping = true
      controls.dampingFactor = 0.06
      controls.enablePan = true
      controls.minDistance = 4
      controls.maxDistance = 20

      scene.add(new THREE.HemisphereLight(0xffffff, 0xb5b1c8, 2.2))
      const keyLight = new THREE.DirectionalLight(0xffffff, 2.4)
      keyLight.position.set(5, 8, 6)
      scene.add(keyLight)

      const geometry = createShape(spec)
      const material = new THREE.MeshStandardMaterial({
        color: spec.shape === 'sphere' ? COLORS.sphere : COLORS.surface,
        roughness: 0.55,
        metalness: 0.05,
        transparent: true,
        opacity: 0.82,
        side: THREE.DoubleSide,
      })
      const mesh = new THREE.Mesh(geometry, material)
      scene.add(mesh)

      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(geometry, 25),
        new THREE.LineBasicMaterial({ color: COLORS.edge, linewidth: 1 }),
      )
      scene.add(edges)

      const grid = new THREE.GridHelper(12, 12, COLORS.grid, COLORS.grid)
      grid.position.y = -(spec.height ?? spec.radius ?? 3) / 2 - 0.15
      scene.add(grid)

      const resize = () => {
        if (!renderer || container.clientWidth <= 0) return
        camera.aspect = container.clientWidth / HEIGHT
        camera.updateProjectionMatrix()
        renderer.setSize(container.clientWidth, HEIGHT)
      }
      const observer = new ResizeObserver(resize)
      observer.observe(container)

      let frame = 0
      const animate = () => {
        frame = window.requestAnimationFrame(animate)
        controls.update()
        renderer?.render(scene, camera)
      }
      animate()

      return () => {
        window.cancelAnimationFrame(frame)
        observer.disconnect()
        controls.dispose()
        geometry.dispose()
        material.dispose()
        grid.geometry.dispose()
        Array.isArray(grid.material)
          ? grid.material.forEach((item) => item.dispose())
          : grid.material.dispose()
        renderer?.dispose()
      }
    } catch (caught) {
      renderer?.dispose()
      const errorMessage = document.createElement('div')
      errorMessage.className = 'visualization-error'
      errorMessage.setAttribute('role', 'alert')
      errorMessage.textContent = getErrorMessage(caught)
      container.replaceChildren(errorMessage)
    }

    return undefined
  }, [spec])

  const shapeNames: Record<Geometry3DVisualization['shape'], string> = {
    cube: 'hình lập phương',
    cuboid: 'hình hộp chữ nhật',
    box: 'hình hộp',
    pyramid: 'hình chóp',
    prism: 'hình lăng trụ',
    cone: 'hình nón',
    cylinder: 'hình trụ',
    sphere: 'hình cầu',
  }

  return (
    <div className="visualization-shell">
      <div
        ref={containerRef}
        className="geometry-board"
        role="img"
        aria-label={spec.title ?? shapeNames[spec.shape]}
      />
      <div className="visualization-legend">
        <span>
          <i style={{ backgroundColor: '#6658c4' }} />
          <code>{spec.title ?? shapeNames[spec.shape]}</code>
        </span>
        <small>Kéo để xoay · cuộn để phóng to · kéo chuột phải để di chuyển</small>
      </div>
    </div>
  )
}

export default Geometry3DVisualization
