import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type {
  ChangeEvent,
  ClipboardEvent,
  FormEvent,
  KeyboardEvent,
  PointerEvent as ReactPointerEvent,
} from 'react'
import {
  ArrowUp,
  Atom,
  BadgeCheck,
  BookOpen,
  Camera,
  Calculator,
  Check,
  CircleAlert,
  Flag,
  Menu,
  MessageCircle,
  Paperclip,
  Pencil,
  Pin,
  Plus,
  Printer,
  Search,
  Shapes,
  ShieldCheck,
  Sparkles,
  Trash2,
  Mic,
  X,
} from 'lucide-react'
import './App.css'
import { answersEquivalent } from './practice'

const MarkdownMessage = lazy(() => import('./MarkdownMessage'))

function AIText({
  content,
  inline = false,
}: {
  content: string
  inline?: boolean
}) {
  return (
    <Suspense fallback={<span className="markdown-loading">Đang hiển thị...</span>}>
      <MarkdownMessage content={content} inline={inline} />
    </Suspense>
  )
}

type Message = {
  id: string
  role: 'user' | 'assistant'
  content: string
  createdAt: string
  image?: string
  verified?: boolean
  practice?: PracticeSession
}

type PracticeQuestion = {
  question: string
  type: 'mcq' | 'true_false' | 'short_answer'
  options: string[]
  answer: string
  explanation: string
  difficulty: number
  topic: string
}

type PracticeSession = {
  questions: PracticeQuestion[]
  answers: string[]
  submitted: boolean
}

type ExamSession = {
  topic: string
  questions: PracticeQuestion[]
  answers: string[]
  flaggedQuestions: boolean[]
  submitted: boolean
  remainingSeconds: number
}

type ImageAttachment = {
  data: string
  dataUrl: string
  mimeType: string
}

type Conversation = {
  id: string
  title: string
  pinned?: boolean
  titleCustomized?: boolean
  messages: Message[]
  conversationId: string | null
  updatedAt: string
}

type Topic = {
  icon: typeof Calculator
  title: string
  description: string
  questions: string[]
  color: string
}

type HealthStatus = 'checking' | 'ready' | 'needs-key' | 'offline'
type ChatMode = 'full' | 'hint'

const HISTORY_STORAGE_KEY = 'mathmate.conversations.v1'
const MODE_STORAGE_KEY = 'mathmate.chat-mode.v1'
const EMPTY_MESSAGES: Message[] = []
const MIN_SIDEBAR_WIDTH = 220
const MAX_SIDEBAR_WIDTH = 460

type ChatResponse = {
  answer: string
  conversation_id: string
  verified: boolean
}

type SpeechRecognitionResultLike = {
  isFinal: boolean
  0: { transcript: string }
}

type SpeechRecognitionEventLike = {
  resultIndex: number
  results: ArrayLike<SpeechRecognitionResultLike>
}

type SpeechRecognitionLike = {
  lang: string
  continuous: boolean
  interimResults: boolean
  start: () => void
  stop: () => void
  abort: () => void
  onstart: (() => void) | null
  onresult: ((event: SpeechRecognitionEventLike) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onnomatch: (() => void) | null
  onend: (() => void) | null
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionConstructor
    webkitSpeechRecognition?: SpeechRecognitionConstructor
  }
}

const topics: Topic[] = [
  {
    icon: Calculator,
    title: 'Đại số',
    description: 'Gỡ rối phương trình và biểu thức',
    questions: [
      'Hướng dẫn giải phương trình bậc hai và cho một ví dụ.',
      'Phân tích đa thức x² - 5x + 6 thành nhân tử như thế nào?',
      'Giải thích hằng đẳng thức hiệu hai bình phương và cho ví dụ.',
    ],
    color: 'violet',
  },
  {
    icon: Shapes,
    title: 'Hình học',
    description: 'Khám phá hình vẽ và định lý',
    questions: [
      'Giải thích định lý Pythagoras kèm một ví dụ thực tế.',
      'Làm thế nào tính diện tích hình tròn? Giải thích công thức.',
      'Nêu các dấu hiệu nhận biết hai tam giác đồng dạng.',
    ],
    color: 'blue',
  },
  {
    icon: Atom,
    title: 'Giải tích',
    description: 'Hiểu đạo hàm theo cách trực quan',
    questions: [
      'Đạo hàm là gì? Giải thích đơn giản và cho ví dụ.',
      'Tính đạo hàm của f(x) = x³ - 2x + 1 và trình bày từng bước.',
      'Đạo hàm giúp tìm cực đại, cực tiểu của hàm số như thế nào?',
    ],
    color: 'orange',
  },
]

const quickReview: Topic = {
  icon: BookOpen,
  title: 'Ôn tập nhanh',
  description: 'Ôn tập các mảng lớn của Toán học',
  questions: [
    'Ôn tập nhanh mảng Số học: hệ thống các chủ đề cốt lõi, quy tắc quan trọng và ví dụ tiêu biểu.',
    'Ôn tập nhanh mảng Đại số: tổng quan về biểu thức, phương trình, bất phương trình, hệ phương trình và các dạng bài chính kèm ví dụ.',
    'Ôn tập nhanh mảng Hình học: tổng hợp kiến thức hình phẳng và hình không gian, định lý, công thức diện tích, thể tích cùng ví dụ.',
    'Ôn tập nhanh mảng Hàm số và Giải tích: tổng quan về hàm số, đồ thị, giới hạn, đạo hàm, tích phân và các công thức cần nhớ.',
    'Ôn tập nhanh mảng Lượng giác: hệ thống các tỉ số lượng giác, công thức biến đổi, phương trình lượng giác và ví dụ minh họa.',
    'Ôn tập nhanh mảng Xác suất và Thống kê: tổng quan quy tắc đếm, xác suất, cách đọc và xử lý số liệu thống kê kèm ví dụ.',
  ],
  color: 'green',
}

function isMessage(value: unknown): value is Message {
  return (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    typeof value.id === 'string' &&
    'role' in value &&
    (value.role === 'user' || value.role === 'assistant') &&
    'content' in value &&
    typeof value.content === 'string' &&
    'createdAt' in value &&
    typeof value.createdAt === 'string' &&
    !Number.isNaN(Date.parse(value.createdAt)) &&
    (!('verified' in value) || typeof value.verified === 'boolean') &&
    (!('practice' in value) || isPracticeSession(value.practice))
  )
}

function isPracticeQuestion(value: unknown): value is PracticeQuestion {
  if (
    typeof value !== 'object' ||
    value === null ||
    !('question' in value) ||
    typeof value.question !== 'string' ||
    !('type' in value) ||
    !('options' in value) ||
    !Array.isArray(value.options) ||
    !value.options.every((option) => typeof option === 'string') ||
    !('answer' in value) ||
    typeof value.answer !== 'string' ||
    !('explanation' in value) ||
    typeof value.explanation !== 'string' ||
    !('difficulty' in value) ||
    typeof value.difficulty !== 'number' ||
    !Number.isInteger(value.difficulty) ||
    value.difficulty < 1 ||
    value.difficulty > 3 ||
    !('topic' in value) ||
    typeof value.topic !== 'string'
  ) {
    return false
  }

  if (value.type === 'mcq') {
    return (
      value.options.length === 4 &&
      ['A', 'B', 'C', 'D'].includes(value.answer)
    )
  }
  if (value.type === 'true_false') {
    return (
      value.options.length === 2 &&
      value.options[0] === 'Đúng' &&
      value.options[1] === 'Sai' &&
      value.options.includes(value.answer)
    )
  }
  return value.type === 'short_answer' && value.options.length === 0
}

function isPracticeSession(value: unknown): value is PracticeSession {
  return (
    typeof value === 'object' &&
    value !== null &&
    'questions' in value &&
    Array.isArray(value.questions) &&
    value.questions.length === 3 &&
    value.questions.every(isPracticeQuestion) &&
    new Set(value.questions.map((question) => question.type)).size === 3 &&
    'answers' in value &&
    Array.isArray(value.answers) &&
    value.answers.length === value.questions.length &&
    value.answers.every((answer) => typeof answer === 'string') &&
    'submitted' in value &&
    typeof value.submitted === 'boolean'
  )
}

function isPracticeResponse(
  value: unknown,
): value is { questions: PracticeQuestion[] } {
  return (
    typeof value === 'object' &&
    value !== null &&
    'questions' in value &&
    isPracticeSession({
      questions: value.questions,
      answers: Array.isArray(value.questions)
        ? value.questions.map(() => '')
        : [],
      submitted: false,
    })
  )
}

function isConversation(value: unknown): value is Conversation {
  return (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    typeof value.id === 'string' &&
    'title' in value &&
    typeof value.title === 'string' &&
    (!('pinned' in value) || typeof value.pinned === 'boolean') &&
    (!('titleCustomized' in value) ||
      typeof value.titleCustomized === 'boolean') &&
    'messages' in value &&
    Array.isArray(value.messages) &&
    value.messages.every(isMessage) &&
    'conversationId' in value &&
    (typeof value.conversationId === 'string' || value.conversationId === null) &&
    'updatedAt' in value &&
    typeof value.updatedAt === 'string' &&
    !Number.isNaN(Date.parse(value.updatedAt))
  )
}

function loadConversations(): {
  conversations: Conversation[]
  error: string | null
} {
  try {
    const stored = localStorage.getItem(HISTORY_STORAGE_KEY)
    if (!stored) return { conversations: [], error: null }

    const parsed: unknown = JSON.parse(stored)
    if (!Array.isArray(parsed) || !parsed.every(isConversation)) {
      throw new Error('Dữ liệu lịch sử không đúng định dạng.')
    }

    return { conversations: parsed, error: null }
  } catch (caught) {
    return {
      conversations: [],
      error:
        caught instanceof Error
          ? `Không thể tải lịch sử hội thoại: ${caught.message}`
          : 'Không thể tải lịch sử hội thoại.',
    }
  }
}

function getConversationTitle(message: string): string {
  return message.replace(/\s+/g, ' ').trim().split(' ').slice(0, 5).join(' ')
}

const suggestions: Topic[] = [...topics, quickReview]
const EXAM_BUSY_MESSAGE =
  'Dịch vụ tạo đề thi đang quá tải. Vui lòng thử lại sau ít phút.'

function getErrorMessage(payload: unknown, status: number): string {
  if (
    typeof payload === 'object' &&
    payload !== null &&
    'detail' in payload &&
    typeof payload.detail === 'string'
  ) {
    return payload.detail
  }
  return `Yêu cầu chưa thành công (HTTP ${status}). Vui lòng thử lại.`
}

function isExamBusyError(payload: unknown): boolean {
  return (
    typeof payload === 'object' &&
    payload !== null &&
    'error' in payload &&
    payload.error === 'busy'
  )
}

async function requestConversationTitle(firstMessage: string): Promise<string> {
  const response = await fetch('/api/conversation-title', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ first_message: firstMessage }),
  })

  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    throw new Error('Backend trả về tiêu đề không hợp lệ.')
  }
  if (!response.ok) {
    throw new Error(getErrorMessage(payload, response.status))
  }
  if (
    typeof payload !== 'object' ||
    payload === null ||
    !('title' in payload) ||
    typeof payload.title !== 'string' ||
    !payload.title.trim() ||
    payload.title.trim().split(/\s+/).length > 8
  ) {
    throw new Error('Tiêu đề do Gemini tạo không hợp lệ (tối đa 8 từ).')
  }
  return payload.title.trim()
}

async function compressImage(file: File): Promise<ImageAttachment> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Vui lòng chọn một tệp hình ảnh.')
  }
  if (file.size > 20_000_000) {
    throw new Error('Ảnh gốc quá lớn (tối đa 20 MB).')
  }

  const bitmap = await createImageBitmap(file)
  try {
    const scale = Math.min(1, 1500 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Không thể xử lý ảnh trên trình duyệt này.')
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)

    const createBlob = (quality: number) =>
      new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (blob) => {
            if (blob) resolve(blob)
            else reject(new Error('Không thể nén ảnh đã chọn.'))
          },
          'image/jpeg',
          quality,
        )
      })

    let blob = await createBlob(0.82)
    if (blob.size > 5_000_000) blob = await createBlob(0.62)
    if (blob.size > 5_000_000) {
      throw new Error('Ảnh vẫn quá lớn sau khi nén. Vui lòng chọn ảnh khác.')
    }

    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => {
        if (typeof reader.result === 'string') resolve(reader.result)
        else reject(new Error('Không thể đọc ảnh đã nén.'))
      }
      reader.onerror = () => reject(new Error('Không thể đọc ảnh đã nén.'))
      reader.readAsDataURL(blob)
    })
    const data = dataUrl.split(',', 2)[1]
    if (!data) throw new Error('Dữ liệu ảnh đã nén không hợp lệ.')

    return { data, dataUrl, mimeType: 'image/jpeg' }
  } finally {
    bitmap.close()
  }
}

function loadChatMode(): ChatMode {
  try {
    return localStorage.getItem(MODE_STORAGE_KEY) === 'hint' ? 'hint' : 'full'
  } catch (caught) {
    console.error(
      'Không thể tải chế độ chat đã lưu.',
      caught instanceof Error ? caught.message : caught,
    )
    return 'full'
  }
}

function PracticeCard({
  messageId,
  practice,
  onAnswerChange,
  onSubmit,
}: {
  messageId: string
  practice: PracticeSession
  onAnswerChange: (index: number, answer: string) => void
  onSubmit: () => void
}) {
  const score = practice.questions.reduce((total, question, index) => {
    const correct =
      question.type === 'short_answer'
        ? answersEquivalent(practice.answers[index], question.answer)
        : practice.answers[index] === question.answer
    return total + (correct ? 1 : 0)
  }, 0)
  const allAnswered = practice.answers.every((answer) => answer.trim().length > 0)
  const typeNames = {
    mcq: 'Trắc nghiệm nhiều lựa chọn',
    true_false: 'Đúng / Sai',
    short_answer: 'Trả lời ngắn',
  }

  return (
    <section className="practice-card" aria-label="Bài luyện tập">
      <div className="practice-card-heading">
        <div>
          <strong>Luyện tập tương tự</strong>
          <span>
            <AIText
              content={`3 câu · ${practice.questions[0].topic}`}
              inline
            />
          </span>
        </div>
        {practice.submitted && (
          <span className="practice-score" role="status">
            {score} / {practice.questions.length} câu đúng
          </span>
        )}
      </div>
      {practice.questions.map((question, index) => {
        const answer = practice.answers[index]
        const correct =
          question.type === 'short_answer'
            ? answersEquivalent(answer, question.answer)
            : answer === question.answer

        return (
          <fieldset
            className={`practice-question${practice.submitted ? (correct ? ' practice-correct' : ' practice-incorrect') : ''}`}
            key={`${question.topic}-${index}`}
            disabled={practice.submitted}
          >
            <legend>
              Câu {index + 1} · {typeNames[question.type]} · Mức độ{' '}
              {question.difficulty}/3
            </legend>
            <div className="practice-question-text">
              <AIText content={question.question} />
            </div>
            {question.type === 'short_answer' ? (
              <input
                className="practice-short-answer"
                type="text"
                value={answer}
                placeholder="Nhập số hoặc biểu thức, ví dụ 2(x + 1)"
                aria-label={`Đáp án câu ${index + 1}`}
                onChange={(event) => onAnswerChange(index, event.target.value)}
              />
            ) : (
              <div className="practice-options">
                {question.options.map((option, optionIndex) => {
                  const value =
                    question.type === 'mcq'
                      ? String.fromCharCode(65 + optionIndex)
                      : option
                  return (
                    <label className="practice-option" key={value}>
                      <input
                        type="radio"
                        name={`practice-${messageId}-${index}`}
                        value={value}
                        checked={answer === value}
                        onChange={() => onAnswerChange(index, value)}
                      />
                      <div className="practice-option-text">
                        <AIText
                          content={`${question.type === 'mcq' ? `${value}. ` : ''}${option}`}
                        />
                      </div>
                    </label>
                  )
                })}
              </div>
            )}
            {practice.submitted && (
              <div className="practice-feedback">
                {correct ? (
                  <strong className="answer-correct-message">Đáp án đúng</strong>
                ) : (
                  <>
                    <strong>
                      Chưa đúng. Đáp án: <AIText content={question.answer} inline />
                    </strong>
                  </>
                )}
                <div className="practice-explanation">
                  <strong>Lời giải:</strong>{' '}
                  <AIText content={question.explanation} inline />
                </div>
              </div>
            )}
          </fieldset>
        )
      })}
      {!practice.submitted && (
        <button
          className="practice-submit"
          type="button"
          onClick={onSubmit}
          disabled={!allAnswered}
        >
          Nộp bài và xem kết quả
        </button>
      )}
    </section>
  )
}

function ExamCard({
  exam,
  onAnswerChange,
  onToggleFlag,
  onNavigateToQuestion,
  onExport,
  onSubmit,
  onClose,
}: {
  exam: ExamSession
  onAnswerChange: (index: number, answer: string) => void
  onToggleFlag: (index: number) => void
  onNavigateToQuestion: (index: number) => void
  onExport: (includeAnswers: boolean) => void
  onSubmit: () => void
  onClose: () => void
}) {
  const score = exam.questions.reduce((total, question, index) => {
    const correct =
      question.type === 'short_answer'
        ? answersEquivalent(exam.answers[index], question.answer)
        : exam.answers[index] === question.answer
    return total + (correct ? 1 : 0)
  }, 0)
  const minutes = Math.floor(exam.remainingSeconds / 60)
  const seconds = exam.remainingSeconds % 60
  const timeText = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
  const answeredQuestions = exam.answers.map((answer) => answer.trim().length > 0)
  const answeredCount = answeredQuestions.filter(Boolean).length
  const typeNames = {
    mcq: 'Trắc nghiệm nhiều lựa chọn',
    true_false: 'Đúng / Sai',
    short_answer: 'Trả lời ngắn',
  }

  return (
    <div className="exam-workspace">
      <section className="exam-card" aria-label="Bài thi thử">
        <div className="exam-card-heading">
          <div>
            <strong>Thi thử: {exam.topic}</strong>
            <span>{exam.questions.length} câu</span>
          </div>
          {exam.submitted && (
            <span className="practice-score" role="status">
              {score} / {exam.questions.length} điểm
            </span>
          )}
        </div>
        {!exam.submitted && (
          <div className="exam-timer-dock">
            <span
              className={`exam-timer ${exam.remainingSeconds <= 60 ? 'exam-timer-danger' : ''}`}
              role="timer"
              aria-live="polite"
            >
              {timeText}
            </span>
          </div>
        )}

        {exam.questions.map((question, index) => {
          const answer = exam.answers[index]
          const flagged = exam.flaggedQuestions[index]
          const correct =
            question.type === 'short_answer'
              ? answersEquivalent(answer, question.answer)
              : answer === question.answer

          return (
            <fieldset
              className={`practice-question${exam.submitted ? (correct ? ' practice-correct' : ' practice-incorrect') : ''}`}
              id={`exam-question-${index}`}
              key={`exam-${exam.topic}-${index}`}
              disabled={exam.submitted}
            >
              <legend>
                Câu {index + 1} · {typeNames[question.type]} · Mức độ{' '}
                {question.difficulty}/3
              </legend>
              <div className="exam-question-tools">
                <button
                  className={`exam-flag-toggle${flagged ? ' exam-flagged' : ''}`}
                  type="button"
                  aria-label={`${flagged ? 'Bỏ cờ' : 'Đánh dấu'} câu ${index + 1}`}
                  aria-pressed={flagged}
                  disabled={exam.submitted}
                  onClick={() => onToggleFlag(index)}
                >
                  <Flag size={14} fill={flagged ? 'currentColor' : 'none'} />
                  {flagged ? 'Đã đánh dấu' : 'Đánh dấu câu'}
                </button>
              </div>
              <div className="practice-question-text">
                <AIText content={question.question} />
              </div>
              {question.type === 'short_answer' ? (
                <>
                  <input
                    className="practice-short-answer"
                    type="text"
                    value={answer}
                    placeholder="Nhập số hoặc biểu thức"
                    aria-label={`Đáp án thi câu ${index + 1}`}
                    onChange={(event) => onAnswerChange(index, event.target.value)}
                  />
                  <div className="exam-print-answer-line" aria-hidden="true" />
                </>
              ) : (
                <div className="practice-options">
                  {question.options.map((option, optionIndex) => {
                    const value =
                      question.type === 'mcq'
                        ? String.fromCharCode(65 + optionIndex)
                        : option
                    return (
                      <label className="practice-option" key={value}>
                        <input
                          type="radio"
                          name={`exam-${index}`}
                          value={value}
                          checked={answer === value}
                          onChange={() => onAnswerChange(index, value)}
                        />
                        <span className="exam-print-option-marker" aria-hidden="true">
                          □
                        </span>
                        <div className="practice-option-text">
                          <AIText
                            content={`${question.type === 'mcq' ? `${value}. ` : ''}${option}`}
                          />
                        </div>
                      </label>
                    )
                  })}
                </div>
              )}
              {exam.submitted && (
                <div className="practice-feedback">
                  {correct ? (
                    <strong className="answer-correct-message">Đáp án đúng</strong>
                  ) : (
                    <>
                      <strong>
                        Chưa đúng. Đáp án đúng:{' '}
                        <AIText content={question.answer} inline />
                      </strong>
                    </>
                  )}
                  <div className="practice-explanation">
                    <strong>Lời giải:</strong>{' '}
                    <AIText content={question.explanation} inline />
                  </div>
                </div>
              )}
              {exam.submitted && (
                <div className="exam-print-answer-key">
                  <strong>
                    Đáp án: <AIText content={question.answer} inline />
                  </strong>
                  <div className="practice-explanation">
                    <AIText content={question.explanation} />
                  </div>
                </div>
              )}
            </fieldset>
          )
        })}

        <div className="exam-actions">
          <button
            className="exam-export-button"
            type="button"
            onClick={() => onExport(exam.submitted)}
          >
            {exam.submitted
              ? 'Xuất đề kèm đáp án PDF'
              : 'Xuất đề PDF'}
          </button>
          {!exam.submitted ? (
            <button className="practice-submit" type="button" onClick={onSubmit}>
              Nộp bài thi
            </button>
          ) : (
            <button className="practice-submit" type="button" onClick={onClose}>
              Hoàn thành
            </button>
          )}
        </div>
      </section>
      <aside className="exam-question-nav" aria-label="Theo dõi câu hỏi">
        <div className="exam-question-nav-heading">
          <strong>Theo dõi câu</strong>
          <span>{answeredCount}/{exam.questions.length}</span>
        </div>
        <div className="exam-question-nav-legend">
          {exam.submitted ? (
            <>
              <span><i className="exam-question-legend-correct" />Đúng</span>
              <span><i className="exam-question-legend-incorrect" />Sai/chưa làm</span>
            </>
          ) : (
            <span><i className="exam-question-legend-answered" />Đã làm</span>
          )}
          <span><Flag size={12} fill="currentColor" />Đã đánh dấu</span>
        </div>
        <div className="exam-question-nav-grid">
          {exam.questions.map((question, index) => {
            const answered = answeredQuestions[index]
            const flagged = exam.flaggedQuestions[index]
            const correct =
              question.type === 'short_answer'
                ? answersEquivalent(exam.answers[index], question.answer)
                : exam.answers[index] === question.answer
            const statusClass = exam.submitted
              ? correct
                ? ' exam-question-correct'
                : ' exam-question-incorrect'
              : answered
                ? ' exam-question-answered'
                : ''
            const answerStatus = exam.submitted
              ? correct
                ? ', đúng'
                : answered
                  ? ', sai'
                  : ', chưa làm'
              : answered
                ? ', đã làm'
                : ', chưa làm'
            return (
              <button
                className={`exam-question-nav-button${statusClass}`}
                key={`exam-nav-${index}`}
                type="button"
                aria-label={`Đi tới câu ${index + 1}${answerStatus}${flagged ? ', đã đánh dấu' : ''}`}
                onClick={() => onNavigateToQuestion(index)}
              >
                {index + 1}
                {flagged && (
                  <Flag
                    className="exam-question-nav-flag"
                    size={13}
                    fill="currentColor"
                    aria-hidden="true"
                  />
                )}
              </button>
            )
          })}
        </div>
      </aside>
    </div>
  )
}

function App() {
  const [historyLoad] = useState(loadConversations)
  const [conversations, setConversations] = useState<Conversation[]>(
    historyLoad.conversations,
  )
  const conversationsRef = useRef(conversations)
  const [activeConversationId, setActiveConversationId] = useState<string | null>(
    null,
  )
  const [activeTopic, setActiveTopic] = useState<string | null>(null)
  const [input, setInput] = useState('')
  const [image, setImage] = useState<ImageAttachment | null>(null)
  const [mode, setMode] = useState<ChatMode>(loadChatMode)
  const [loading, setLoading] = useState(false)
  const [streamingContent, setStreamingContent] = useState('')
  const [listening, setListening] = useState(false)
  const [examSession, setExamSession] = useState<ExamSession | null>(null)
  const [examLoading, setExamLoading] = useState(false)
  const [examTopic, setExamTopic] = useState('Đại số')
  const [examCustomTopic, setExamCustomTopic] = useState('')
  const [examCount, setExamCount] = useState(5)
  const [examMinutes, setExamMinutes] = useState(10)
  const [practiceLoadingId, setPracticeLoadingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(historyLoad.error)
  const [health, setHealth] = useState<HealthStatus>('checking')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [sidebarWidth, setSidebarWidth] = useState(260)
  const [sidebarResizing, setSidebarResizing] = useState(false)
  const [model, setModel] = useState('')
  const [printTitle, setPrintTitle] = useState('Lời giải Toán')
  const [printDate, setPrintDate] = useState('')
  const [historySearch, setHistorySearch] = useState('')
  const [editingConversationId, setEditingConversationId] = useState<string | null>(
    null,
  )
  const [titleDraft, setTitleDraft] = useState('')
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const imageInputRef = useRef<HTMLInputElement>(null)
  const cameraInputRef = useRef<HTMLInputElement>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null)
  const activeConversation = conversations.find(
    (conversation) => conversation.id === activeConversationId,
  )
  const messages = activeConversation?.messages ?? EMPTY_MESSAGES
  const selectedTopic = suggestions.find((topic) => topic.title === activeTopic)
  const searchNeedle = historySearch.trim().toLocaleLowerCase('vi')
  const visibleConversations = conversations
    .filter((conversation) => {
      if (!searchNeedle) return true
      const searchableContent = [
        conversation.title,
        ...conversation.messages.map((message) => message.content),
      ]
        .join(' ')
        .toLocaleLowerCase('vi')
      return searchableContent.includes(searchNeedle)
    })
    .sort(
      (first, second) =>
        Number(Boolean(second.pinned)) - Number(Boolean(first.pinned)) ||
        Date.parse(second.updatedAt) - Date.parse(first.updatedAt),
    )

  useEffect(() => {
    try {
      localStorage.setItem(MODE_STORAGE_KEY, mode)
    } catch (caught) {
      console.error(
        'Không thể lưu chế độ chat.',
        caught instanceof Error ? caught.message : caught,
      )
    }
  }, [mode])

  const updateConversations = (
    update: (current: Conversation[]) => Conversation[],
  ) => {
    const updated = update(conversationsRef.current)
    conversationsRef.current = updated
    setConversations(updated)

    try {
      localStorage.setItem(
        HISTORY_STORAGE_KEY,
        JSON.stringify(
          updated.map((conversation) => ({
            ...conversation,
            messages: conversation.messages.map((message) => ({
              id: message.id,
              role: message.role,
              content: message.content,
              createdAt: message.createdAt,
              ...(message.verified ? { verified: true } : {}),
              ...(message.practice ? { practice: message.practice } : {}),
            })),
          })),
        ),
      )
    } catch (caught) {
      console.error(
        'Không thể lưu lịch sử hội thoại.',
        caught instanceof Error ? caught.message : caught,
      )
    }
  }

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/health', { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`Backend trả về HTTP ${response.status}.`)
        }
        return (await response.json()) as {
          configured: boolean
          model: string
        }
      })
      .then((data) => {
        setHealth(data.configured ? 'ready' : 'needs-key')
        setModel(data.model)
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setHealth('offline')
        }
      })
    return () => controller.abort()
  }, [])

  useEffect(
    () => () => {
      recognitionRef.current?.abort()
    },
    [],
  )

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, loading])

  useEffect(() => {
    if (!examSession || examSession.submitted) return
    const timer = window.setInterval(() => {
      setExamSession((current) => {
        if (!current || current.submitted) return current
        if (current.remainingSeconds <= 1) {
          return { ...current, remainingSeconds: 0, submitted: true }
        }
        return {
          ...current,
          remainingSeconds: current.remainingSeconds - 1,
        }
      })
    }, 1000)

    return () => window.clearInterval(timer)
  }, [examSession?.submitted, Boolean(examSession)])

  const updateSidebarWidth = (width: number) => {
    setSidebarWidth(
      Math.min(MAX_SIDEBAR_WIDTH, Math.max(MIN_SIDEBAR_WIDTH, width)),
    )
  }

  const handleSidebarResizePointerDown = (
    event: ReactPointerEvent<HTMLDivElement>,
  ) => {
    if (window.matchMedia('(max-width: 760px)').matches) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    setSidebarResizing(true)
  }

  const handleSidebarResizePointerMove = (
    event: ReactPointerEvent<HTMLDivElement>,
  ) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      updateSidebarWidth(event.clientX)
    }
  }

  const handleSidebarResizeKeyDown = (
    event: KeyboardEvent<HTMLDivElement>,
  ) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      updateSidebarWidth(
        sidebarWidth + (event.key === 'ArrowRight' ? 16 : -16),
      )
    }
  }

  const startNewChat = () => {
    recognitionRef.current?.stop()
    setListening(false)
    setActiveConversationId(null)
    setActiveTopic(null)
    setInput('')
    setImage(null)
    setError(null)
    setSidebarOpen(false)
    textareaRef.current?.focus()
  }

  const selectTopic = (topic: Topic) => {
    setActiveConversationId(null)
    setActiveTopic(topic.title)
    setInput('')
    setImage(null)
    setError(null)
    setSidebarOpen(false)
  }

  const generateConversationTitle = (
    conversationId: string,
    firstMessage: string,
  ) => {
    void requestConversationTitle(firstMessage)
      .then((title) => {
        updateConversations((current) =>
          current.map((conversation) =>
            conversation.id === conversationId &&
            !conversation.titleCustomized
              ? { ...conversation, title }
              : conversation,
          ),
        )
      })
      .catch((caught) => {
        setError(
          caught instanceof Error
            ? `Không tạo được tiêu đề tự động: ${caught.message} Bạn vẫn có thể đổi tên thủ công.`
            : 'Không tạo được tiêu đề tự động. Bạn vẫn có thể đổi tên thủ công.',
        )
      })
  }

  const sendMessage = async (rawMessage = input, attachment = image) => {
    const message = rawMessage.trim()
    if ((!message && !attachment) || loading) return
    const prompt =
      message ||
      'Hãy đọc đề bài trong ảnh và hỏi lại để xác nhận nội dung trước khi giải.'
    const displayMessage = message || 'Đề bài trong ảnh'

    const localConversationId = activeConversation?.id ?? crypto.randomUUID()
    const isNewConversation = !activeConversation
    const messageTime = new Date().toISOString()
    const userMessage: Message = {
      id: crypto.randomUUID(),
      role: 'user',
      content: displayMessage,
      createdAt: messageTime,
      ...(attachment ? { image: attachment.dataUrl } : {}),
    }

    setError(null)
    const updatedConversation: Conversation = {
      ...(activeConversation ?? {}),
      id: localConversationId,
      title: activeConversation?.title ?? getConversationTitle(displayMessage),
      messages: [...messages, userMessage],
      conversationId: activeConversation?.conversationId ?? null,
      updatedAt: messageTime,
    }
    updateConversations((current) => [
      updatedConversation,
      ...current.filter((conversation) => conversation.id !== localConversationId),
    ])
    setActiveConversationId(localConversationId)
    setActiveTopic(null)
    setInput('')
    setImage(null)
    setLoading(true)
    setStreamingContent('')
    setSidebarOpen(false)

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
        },
        body: JSON.stringify({
          message: prompt,
          conversation_id: activeConversation?.conversationId ?? null,
          mode,
          ...(attachment
            ? {
                image: {
                  data: attachment.data,
                  mime_type: attachment.mimeType,
                },
              }
            : {}),
        }),
      })
      if (!response.ok) {
        let payload: unknown
        try {
          payload = await response.json()
        } catch {
          payload = null
        }
        throw new Error(getErrorMessage(payload, response.status))
      }

      if (response.headers.get('content-type')?.includes('text/event-stream')) {
        if (!response.body) {
          throw new Error('Máy chủ không hỗ trợ luồng trả lời.')
        }

        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let streamedText = ''
        let conversationId = ''
        let verified = false
        let buffer = ''

        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          buffer += decoder.decode(value, { stream: true })
          const events = buffer.split('\n\n')
          buffer = events.pop() ?? ''

          for (const event of events) {
            const dataLine = event
              .split('\n')
              .find((line) => line.startsWith('data: '))
            if (!dataLine) continue
            const payload = JSON.parse(dataLine.slice(6)) as
              | { type: 'delta'; text: string }
              | { type: 'done'; conversation_id: string; verified: boolean }

            if (payload.type === 'delta') {
              streamedText += payload.text
              setStreamingContent(streamedText)
            } else {
              conversationId = payload.conversation_id
              verified = payload.verified
            }
          }
        }

        if (!streamedText) {
          throw new Error('Gemini không trả về nội dung văn bản.')
        }

        const assistantMessage: Message = {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: streamedText,
          createdAt: new Date().toISOString(),
          verified,
        }
        setStreamingContent('')
        updateConversations((current) =>
          current.map((conversation) =>
            conversation.id === localConversationId
              ? {
                  ...conversation,
                  messages: [...conversation.messages, assistantMessage],
                  conversationId: conversationId,
                  updatedAt: assistantMessage.createdAt,
                }
              : conversation,
          ),
        )
        if (isNewConversation) {
          generateConversationTitle(localConversationId, displayMessage)
        }
        return
      }

      let payload: unknown
      try {
        payload = await response.json()
      } catch {
        throw new Error(
          response.ok
            ? 'Backend trả về dữ liệu không hợp lệ.'
            : `Backend trả về lỗi HTTP ${response.status}. Hãy kiểm tra log backend.`,
        )
      }

      if (!response.ok) {
        throw new Error(getErrorMessage(payload, response.status))
      }

      if (
        typeof payload !== 'object' ||
        payload === null ||
        !('answer' in payload) ||
        typeof payload.answer !== 'string' ||
        !('conversation_id' in payload) ||
        typeof payload.conversation_id !== 'string' ||
        !('verified' in payload) ||
        typeof payload.verified !== 'boolean'
      ) {
        throw new Error('Dữ liệu trả về từ máy chủ không hợp lệ.')
      }

      const result = payload as ChatResponse
      const assistantMessage: Message = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: result.answer,
        createdAt: new Date().toISOString(),
        verified: result.verified,
      }
      updateConversations((current) =>
        current.map((conversation) =>
          conversation.id === localConversationId
            ? {
                ...conversation,
                messages: [...conversation.messages, assistantMessage],
                conversationId: result.conversation_id,
                updatedAt: assistantMessage.createdAt,
              }
            : conversation,
        ),
      )
      if (isNewConversation) {
        generateConversationTitle(localConversationId, displayMessage)
      }
    } catch (caught) {
      setStreamingContent('')
      updateConversations((current) =>
        current.flatMap((conversation) => {
          if (conversation.id !== localConversationId) return [conversation]

          const remainingMessages = conversation.messages.filter(
            (item) => item.id !== userMessage.id,
          )
          if (isNewConversation && remainingMessages.length === 0) return []
          return [{ ...conversation, messages: remainingMessages }]
        }),
      )
      if (isNewConversation) setActiveConversationId(null)
      setInput(message)
      setImage(attachment)
      setError(
        caught instanceof Error
          ? caught.message
          : 'Đã xảy ra lỗi không xác định. Vui lòng thử lại.',
      )
      textareaRef.current?.focus()
    } finally {
      setLoading(false)
    }
  }

  const startExam = async () => {
    if (examLoading) return
    const topic =
      examTopic === 'Khác' ? examCustomTopic.trim() : examTopic
    if (!topic) {
      setError('Vui lòng nhập chủ đề cụ thể cho đề thi.')
      return
    }
    setExamLoading(true)
    setError(null)
    try {
      const response = await fetch('/api/exam', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic,
          question_count: examCount,
          time_minutes: examMinutes,
        }),
      })
      const payload: unknown = await response.json()
      if (!response.ok) {
        if (isExamBusyError(payload)) {
          throw new Error(EXAM_BUSY_MESSAGE)
        }
        throw new Error(getErrorMessage(payload, response.status))
      }
      if (
        typeof payload !== 'object' ||
        payload === null ||
        !('questions' in payload) ||
        !Array.isArray(payload.questions) ||
        payload.questions.length !== examCount ||
        !payload.questions.every(isPracticeQuestion)
      ) {
        throw new Error('Dữ liệu đề thi thử không hợp lệ.')
      }
      const questions = payload.questions as PracticeQuestion[]

      setExamSession({
        topic,
        questions,
        answers: questions.map(() => ''),
        flaggedQuestions: questions.map(() => false),
        submitted: false,
        remainingSeconds: examMinutes * 60,
      })
      setActiveTopic(null)
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'Không thể tạo đề thi thử.',
      )
    } finally {
      setExamLoading(false)
    }
  }

  const changeExamAnswer = (index: number, answer: string) => {
    setExamSession((current) =>
      current
        ? {
            ...current,
            answers: current.answers.map((value, answerIndex) =>
              answerIndex === index ? answer : value,
            ),
          }
        : current,
    )
  }

  const toggleExamFlag = (index: number) => {
    setExamSession((current) =>
      current
        ? {
            ...current,
            flaggedQuestions: current.flaggedQuestions.map((flagged, flagIndex) =>
              flagIndex === index ? !flagged : flagged,
            ),
          }
        : current,
    )
  }

  const navigateToExamQuestion = (index: number) => {
    document
      .getElementById(`exam-question-${index}`)
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const submitExam = () => {
    setExamSession((current) =>
      current ? { ...current, submitted: true } : current,
    )
  }

  const closeExam = () => {
    setExamSession(null)
  }

  const startPractice = async (
    messageId: string,
    question: string,
    answer: string,
  ) => {
    if (practiceLoadingId) return
    setPracticeLoadingId(messageId)
    setError(null)
    try {
      const response = await fetch('/api/practice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, answer }),
      })
      let payload: unknown
      try {
        payload = await response.json()
      } catch {
        throw new Error('Backend trả về dữ liệu luyện tập không hợp lệ.')
      }
      if (!response.ok) {
        throw new Error(getErrorMessage(payload, response.status))
      }
      if (!isPracticeResponse(payload)) {
        throw new Error('Bộ câu hỏi trả về không đúng định dạng.')
      }

      const practice: PracticeSession = {
        questions: payload.questions,
        answers: payload.questions.map(() => ''),
        submitted: false,
      }
      updateConversations((current) =>
        current.map((conversation) => ({
          ...conversation,
          messages: conversation.messages.map((message) =>
            message.id === messageId ? { ...message, practice } : message,
          ),
        })),
      )
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'Không thể tạo bài luyện tập. Vui lòng thử lại.',
      )
    } finally {
      setPracticeLoadingId(null)
    }
  }

  const changePracticeAnswer = (
    messageId: string,
    questionIndex: number,
    answer: string,
  ) => {
    updateConversations((current) =>
      current.map((conversation) => ({
        ...conversation,
        messages: conversation.messages.map((message) => {
          if (!message.practice || message.id !== messageId) return message
          const answers = [...message.practice.answers]
          answers[questionIndex] = answer
          return {
            ...message,
            practice: { ...message.practice, answers },
          }
        }),
      })),
    )
  }

  const submitPractice = (messageId: string) => {
    updateConversations((current) =>
      current.map((conversation) => ({
        ...conversation,
        messages: conversation.messages.map((message) =>
          message.id === messageId &&
          message.practice &&
          message.practice.answers.every((answer) => answer.trim())
            ? {
                ...message,
                practice: { ...message.practice, submitted: true },
              }
            : message,
        ),
      })),
    )
  }

  const openConversation = (conversation: Conversation) => {
    if (loading) return
    setActiveConversationId(conversation.id)
    setActiveTopic(null)
    setInput('')
    setImage(null)
    setError(null)
    setSidebarOpen(false)
  }

  const startRenamingConversation = (conversation: Conversation) => {
    setEditingConversationId(conversation.id)
    setTitleDraft(conversation.title)
  }

  const saveConversationTitle = (
    event: FormEvent<HTMLFormElement>,
    conversationId: string,
  ) => {
    event.preventDefault()
    const title = titleDraft.trim()
    if (!title) {
      setError('Tên cuộc trò chuyện không được để trống.')
      return
    }

    updateConversations((current) =>
      current.map((conversation) =>
        conversation.id === conversationId
          ? { ...conversation, title, titleCustomized: true }
          : conversation,
      ),
    )
    setEditingConversationId(null)
    setTitleDraft('')
    setError(null)
  }

  const toggleConversationPin = (conversationId: string) => {
    updateConversations((current) =>
      current.map((conversation) =>
        conversation.id === conversationId
          ? { ...conversation, pinned: !conversation.pinned }
          : conversation,
      ),
    )
  }

  const deleteConversation = (conversation: Conversation) => {
    if (!window.confirm(`Xóa cuộc trò chuyện "${conversation.title}"?`)) return

    updateConversations((current) =>
      current.filter((item) => item.id !== conversation.id),
    )
    if (activeConversationId === conversation.id) {
      setActiveConversationId(null)
      setActiveTopic(null)
    }
    if (editingConversationId === conversation.id) {
      setEditingConversationId(null)
      setTitleDraft('')
    }
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void sendMessage()
  }

  const addImage = async (file: File | undefined) => {
    if (!file || loading) return
    try {
      const compressed = await compressImage(file)
      setImage(compressed)
      setError(null)
      textareaRef.current?.focus()
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : 'Không thể xử lý ảnh. Vui lòng thử lại.',
      )
    }
  }

  const handleImageChange = (event: ChangeEvent<HTMLInputElement>) => {
    void addImage(event.currentTarget.files?.[0])
    event.currentTarget.value = ''
  }

  const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const imageItem = Array.from(event.clipboardData.items).find((item) =>
      item.type.startsWith('image/'),
    )
    if (!imageItem) return
    const file = imageItem.getAsFile()
    if (!file) return
    event.preventDefault()
    void addImage(file)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void sendMessage()
    }
  }

  const toggleSpeechInput = async () => {
    if (listening) {
      recognitionRef.current?.stop()
      setListening(false)
      return
    }

    const Recognition =
      window.SpeechRecognition ?? window.webkitSpeechRecognition
    if (!Recognition) {
      setError(
        'Trình duyệt không hỗ trợ nhập giọng nói. Hãy dùng Chrome hoặc Edge.',
      )
      return
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Trình duyệt không thể truy cập micro. Hãy dùng Chrome hoặc Edge.')
      return
    }

    let microphoneStream: MediaStream
    try {
      microphoneStream = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch (caught) {
      if (caught instanceof DOMException) {
        if (caught.name === 'NotAllowedError' || caught.name === 'SecurityError') {
          setError(
            'Truy cập micro bị từ chối. Hãy cho phép micro trong biểu tượng khối bên thanh địa chỉ.',
          )
        } else if (caught.name === 'NotFoundError') {
          setError('Không tìm thấy thiết bị micro trên máy tính.')
        } else if (caught.name === 'NotReadableError') {
          setError('Micro đang được ứng dụng khác sử dụng hoặc bị thiết bị chặn.')
        } else {
          setError('Không thể mở micro. Hãy kiểm tra thiết bị và quyền truy cập.')
        }
      } else {
        setError('Không thể mở micro. Hãy thử lại.')
      }
      return
    }
    for (const track of microphoneStream.getTracks()) track.stop()

    const recognition = new Recognition()
    recognition.lang = 'vi-VN'
    recognition.continuous = false
    recognition.interimResults = true
    const baseInput = input

    recognition.onstart = () => {
      setListening(true)
      setError(null)
    }
    recognition.onresult = (event) => {
      let transcript = ''
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        transcript += event.results[index][0].transcript
      }
      const spokenText = transcript.trim()
      setInput(
        spokenText
          ? `${baseInput}${baseInput.trim() ? ' ' : ''}${spokenText}`
          : baseInput,
      )
    }
    recognition.onerror = (event) => {
      setListening(false)
      if (event.error === 'not-allowed') {
        setError('Bạn chưa cấp quyền sử dụng micro cho trang web.')
      } else if (event.error === 'no-speech') {
        setError('Không nghe thấy giọng nói. Hãy thử nhấn micro và nói lại.')
      } else if (event.error === 'audio-capture') {
        setError('Không mở được micro. Hãy kiểm tra thiết bị ghi âm.')
      } else if (event.error === 'network') {
        setError('Dịch vụ nhận giọng nói bị gián đoạn mạng. Hãy kiểm tra Internet.')
      } else if (event.error === 'language-not-supported') {
        setError('Trình duyệt không hỗ trợ nhận dạng tiếng Việt.')
      } else if (event.error !== 'aborted') {
        setError('Không thể nhận giọng nói lúc này. Vui lòng thử lại.')
      }
    }
    recognition.onnomatch = () => {
      setListening(false)
      setError('Không nhận dạng được lời nói. Hãy nói gần micro và rõ hơn.')
    }
    recognition.onend = () => {
      setListening(false)
      recognitionRef.current = null
    }

    recognitionRef.current = recognition
    setListening(true)
    setError(null)
    try {
      recognition.start()
    } catch {
      setListening(false)
      recognitionRef.current = null
      setError('Micro đang được sử dụng. Hãy thử lại sau giây lát.')
    }
  }

  const statusLabel = {
    checking: 'Đang kết nối',
    ready: 'Gia sư đang online',
    'needs-key': 'Cần cấu hình API',
    offline: 'Backend chưa kết nối',
  }[health]

  const printContent = (messageId?: string) => {
    document.body.dataset.printMode = messageId ? 'answer' : 'conversation'
    flushSync(() => {
      setPrintTitle(
        activeConversation?.title ??
          (messageId ? 'Lời giải Toán' : 'Gia sư Toán'),
      )
      setPrintDate(
        `Ngày xuất: ${new Date().toLocaleString(
          'vi-VN',
          {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          },
        )}`,
      )
    })
    let selectedMessage: HTMLElement | undefined
    if (messageId) {
      selectedMessage = Array.from(
        document.querySelectorAll<HTMLElement>('.message-row'),
      ).find((element) => element.dataset.messageId === messageId)
      selectedMessage?.setAttribute('data-print-selected', 'true')
    }

    const cleanup = () => {
      delete document.body.dataset.printMode
      selectedMessage?.removeAttribute('data-print-selected')
      window.removeEventListener('afterprint', cleanup)
    }

    window.addEventListener('afterprint', cleanup, { once: true })
    try {
      window.print()
    } finally {
      cleanup()
    }
  }

  const printExam = (includeAnswers: boolean) => {
    if (!examSession) return
    document.body.dataset.printMode = includeAnswers
      ? 'exam-answers'
      : 'exam'
    flushSync(() => {
      setPrintTitle(
        includeAnswers
          ? `Đề thi thử và đáp án - ${examSession.topic}`
          : `Đề thi thử - ${examSession.topic}`,
      )
      setPrintDate(
        `Ngày xuất: ${new Date().toLocaleString('vi-VN', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })}`,
      )
    })

    const cleanup = () => {
      delete document.body.dataset.printMode
      window.removeEventListener('afterprint', cleanup)
    }

    window.addEventListener('afterprint', cleanup, { once: true })
    try {
      window.print()
    } finally {
      cleanup()
    }
  }

  return (
    <div
      className={`app-shell ${sidebarResizing ? 'sidebar-resizing' : ''}`}
    >
      {sidebarOpen && (
        <button
          className="sidebar-backdrop"
          aria-label="Đóng menu"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`sidebar ${sidebarOpen ? 'sidebar-open' : ''}`}
        style={{ width: sidebarWidth, minWidth: sidebarWidth }}
      >
        <div className="brand">
          <div className="brand-mark">
            <img src="/logo-toi-yeu-toan.png" alt="Logo Tôi yêu Toán học" />
          </div>
          <div className="brand-copy">
            <strong>mathmate</strong>
            <span>GIA SƯ CỦA BẠN</span>
          </div>
          <button
            className="icon-button sidebar-close"
            aria-label="Đóng menu"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={19} />
          </button>
        </div>

        <button
          className="new-chat-button"
          onClick={startNewChat}
          disabled={loading}
        >
          <Plus size={18} />
          <span>Cuộc trò chuyện mới</span>
        </button>

        <div className="sidebar-section">
          <p className="section-label">KHÁM PHÁ TOÁN HỌC</p>
          {[...topics, quickReview].map((topic) => {
            const Icon = topic.icon
            return (
              <button
                className={`topic-link ${activeTopic === topic.title ? 'topic-link-active' : ''}`}
                key={topic.title}
                onClick={() => selectTopic(topic)}
              >
                <Icon size={17} />
                <span>{topic.title}</span>
              </button>
            )
          })}
        </div>

        <div className="sidebar-history">
          <p className="section-label">LỊCH SỬ HỘI THOẠI</p>
          <label className="history-search">
            <Search size={14} aria-hidden="true" />
            <input
              type="search"
              value={historySearch}
              onChange={(event) => setHistorySearch(event.target.value)}
              placeholder="Tìm hội thoại..."
              aria-label="Tìm kiếm lịch sử hội thoại"
            />
          </label>
          {conversations.length === 0 ? (
            <p className="history-empty">Các cuộc trò chuyện sẽ hiện ở đây.</p>
          ) : visibleConversations.length === 0 ? (
            <p className="history-empty">Không tìm thấy hội thoại khớp.</p>
          ) : (
            <div className="history-list">
              {visibleConversations.map((conversation) => (
                <div
                  className={`history-item ${activeConversationId === conversation.id ? 'history-item-active' : ''}`}
                  key={conversation.id}
                >
                  {editingConversationId === conversation.id ? (
                    <form
                      className="history-rename-form"
                      onSubmit={(event) =>
                        saveConversationTitle(event, conversation.id)
                      }
                    >
                      <input
                        autoFocus
                        type="text"
                        value={titleDraft}
                        maxLength={80}
                        aria-label="Tên cuộc trò chuyện mới"
                        onChange={(event) => setTitleDraft(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === 'Escape') {
                            setEditingConversationId(null)
                            setTitleDraft('')
                          }
                        }}
                      />
                      <button type="submit" aria-label="Lưu tên">
                        <Check size={14} />
                      </button>
                      <button
                        type="button"
                        aria-label="Hủy đổi tên"
                        onClick={() => {
                          setEditingConversationId(null)
                          setTitleDraft('')
                        }}
                      >
                        <X size={14} />
                      </button>
                    </form>
                  ) : (
                    <>
                      <button
                        className="history-item-open"
                        type="button"
                        onClick={() => openConversation(conversation)}
                        disabled={loading}
                        aria-current={
                          activeConversationId === conversation.id
                            ? 'page'
                            : undefined
                        }
                        title={conversation.title}
                      >
                        <MessageCircle size={15} />
                        <span>
                          <AIText content={conversation.title} inline />
                        </span>
                        {conversation.pinned && (
                          <Pin
                            className="history-pinned-icon"
                            size={12}
                            aria-label="Đã ghim"
                          />
                        )}
                      </button>
                      <div className="history-item-actions">
                        <button
                          type="button"
                          className={conversation.pinned ? 'history-action-active' : ''}
                          aria-label={
                            conversation.pinned
                              ? 'Bỏ ghim cuộc trò chuyện'
                              : 'Ghim cuộc trò chuyện'
                          }
                          title={
                            conversation.pinned
                              ? 'Bỏ ghim'
                              : 'Ghim lên đầu'
                          }
                          onClick={() =>
                            toggleConversationPin(conversation.id)
                          }
                        >
                          <Pin size={13} />
                        </button>
                        <button
                          type="button"
                          aria-label="Đổi tên cuộc trò chuyện"
                          title="Đổi tên"
                          onClick={() =>
                            startRenamingConversation(conversation)
                          }
                        >
                          <Pencil size={13} />
                        </button>
                        <button
                          type="button"
                          className="history-delete-button"
                          aria-label="Xóa cuộc trò chuyện"
                          title="Xóa"
                          onClick={() => deleteConversation(conversation)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="sidebar-footer">
          <div className="avatar avatar-student">B</div>
          <div className="student-copy">
            <strong>Góc học tập</strong>
            <span>Sẵn sàng khám phá</span>
          </div>
          <ShieldCheck size={17} className="privacy-icon" />
        </div>
        <div
          className="sidebar-resize-handle"
          role="separator"
          aria-label="Điều chỉnh độ rộng thanh bên"
          aria-orientation="vertical"
          aria-valuemin={MIN_SIDEBAR_WIDTH}
          aria-valuemax={MAX_SIDEBAR_WIDTH}
          aria-valuenow={sidebarWidth}
          tabIndex={0}
          onPointerDown={handleSidebarResizePointerDown}
          onPointerMove={handleSidebarResizePointerMove}
          onPointerUp={() => setSidebarResizing(false)}
          onPointerCancel={() => setSidebarResizing(false)}
          onLostPointerCapture={() => setSidebarResizing(false)}
          onKeyDown={handleSidebarResizeKeyDown}
        />
      </aside>

      <main className="main-panel">
        <div className="print-header">
          <img src="/logo-toi-yeu-toan.png" alt="Logo Tôi yêu Toán học" />
          <div>
            <p className="print-brand-name">MATHMATE · GIA SƯ TOÁN</p>
            <h1>{printTitle}</h1>
            <p className="print-export-date">{printDate}</p>
          </div>
        </div>
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="icon-button menu-button"
              aria-label="Mở menu"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu size={21} />
            </button>
            <div className="breadcrumb">
              <span>Không gian học tập</span>
              <span className="breadcrumb-divider">/</span>
              <strong>Gia sư Toán</strong>
            </div>
          </div>
          <div className="topbar-actions">
            <div className={`connection-status status-${health}`}>
              <span className="status-dot" />
              <span>{statusLabel}</span>
            </div>
            {messages.length > 0 && (
              <button
                className="top-export-button"
                type="button"
                onClick={() => printContent()}
                title="Xuất cuộc trò chuyện thành PDF"
              >
                <Printer size={15} />
                <span>Xuất PDF</span>
              </button>
            )}
            <button
              className="top-new-chat"
              onClick={startNewChat}
              disabled={loading}
              title="Bắt đầu cuộc trò chuyện mới"
            >
              <Plus size={17} />
              <span>Mới</span>
            </button>
          </div>
        </header>

        <section className="chat-area" aria-live="polite">
          {messages.length === 0 ? (
            <div
              className={`welcome-screen${examSession ? ' welcome-screen-exam' : ''}`}
            >
              <div className="welcome-orbit">
                <div className="orbit orbit-one" />
                <div className="orbit orbit-two" />
                <div className="orbit-core">
                  <img src="/logo-toi-yeu-toan.png" alt="Logo Tôi yêu Toán học" />
                </div>
                <span className="orbit-sparkle sparkle-one">✦</span>
                <span className="orbit-sparkle sparkle-two">✧</span>
              </div>
              <div className="welcome-eyebrow">
                <Sparkles size={14} />
                <span>HỌC TOÁN THEO CÁCH THẬT DỄ HIỂU</span>
              </div>
              <h1>
                Mỗi bài toán,
                <br />
                <span>một bước tiến.</span>
              </h1>
              <p className="welcome-description">
                Hỏi công thức, gửi bài tập hay cùng khám phá một khái niệm mới.
                Gia sư luôn sẵn sàng đồng hành cùng bạn.
              </p>

              {examSession ? (
                <ExamCard
                  exam={examSession}
                  onAnswerChange={changeExamAnswer}
                  onToggleFlag={toggleExamFlag}
                  onNavigateToQuestion={navigateToExamQuestion}
                  onExport={printExam}
                  onSubmit={submitExam}
                  onClose={closeExam}
                />
              ) : selectedTopic ? (
                <div
                  className={`topic-explorer ${selectedTopic === quickReview ? 'topic-explorer-review' : ''}`}
                >
                  {selectedTopic === quickReview ? (
                    <>
                      <h2>Chế độ thi thử</h2>
                      <p>Chọn chủ đề, số câu và thời gian làm bài.</p>
                      <div className="exam-setup">
                        <label>
                          <span>Chủ đề</span>
                          <select
                            value={examTopic}
                            onChange={(event) => setExamTopic(event.target.value)}
                          >
                            {[
                              'Số học',
                              'Đại số',
                              'Hình học',
                              'Hàm số và Giải tích',
                              'Lượng giác',
                              'Xác suất và Thống kê',
                              'Khác',
                            ].map((topic) => (
                              <option key={topic} value={topic}>
                                {topic}
                              </option>
                            ))}
                          </select>
                          {examTopic === 'Khác' && (
                            <input
                              type="text"
                              value={examCustomTopic}
                              onChange={(event) =>
                                setExamCustomTopic(event.target.value)
                              }
                              placeholder="Nhập chủ đề cụ thể..."
                              maxLength={100}
                              aria-label="Chủ đề thi tùy chỉnh"
                            />
                          )}
                        </label>
                        <label>
                          <span>Số câu</span>
                          <select
                            value={examCount}
                            onChange={(event) =>
                              setExamCount(Number(event.target.value))
                            }
                          >
                            {[3, 5, 10, 15, 25, 30].map((count) => (
                              <option key={count} value={count}>
                                {count} câu
                              </option>
                            ))}
                          </select>
                        </label>
                        <label>
                          <span>Thời gian</span>
                          <select
                            value={examMinutes}
                            onChange={(event) =>
                              setExamMinutes(Number(event.target.value))
                            }
                          >
                            {[5, 10, 15, 30, 45, 60].map((minutes) => (
                              <option key={minutes} value={minutes}>
                                {minutes} phút
                              </option>
                            ))}
                          </select>
                        </label>
                        <button
                          className="exam-start-button"
                          type="button"
                          onClick={() => void startExam()}
                          disabled={
                            examLoading ||
                            (examTopic === 'Khác' &&
                              examCustomTopic.trim().length === 0)
                          }
                        >
                          {examLoading ? 'Đang tạo đề...' : 'Bắt đầu thi thử'}
                        </button>
                      </div>
                      <h3 className="exam-review-heading">Hoặc ôn tập theo chủ đề</h3>
                      <div className="topic-question-list">
                        {selectedTopic.questions.map((question) => (
                          <button
                            className="topic-question"
                            key={question}
                            onClick={() => void sendMessage(question)}
                            disabled={loading}
                          >
                            <span>{question}</span>
                            <span aria-hidden="true">↗</span>
                          </button>
                        ))}
                      </div>
                    </>
                  ) : (
                    <>
                      <h2>Khám phá {selectedTopic.title.toLowerCase()}</h2>
                      <p>Chọn một câu hỏi gợi ý hoặc nhập câu hỏi của riêng bạn bên dưới.</p>
                      <div className="topic-question-list">
                        {selectedTopic.questions.map((question) => (
                          <button
                            className="topic-question"
                            key={question}
                            onClick={() => void sendMessage(question)}
                            disabled={loading}
                          >
                            <span>{question}</span>
                            <span aria-hidden="true">↗</span>
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <div className="suggestion-grid">
                  {suggestions.map((item) => {
                    const Icon = item.icon
                    return (
                      <button
                        className="suggestion-card"
                        key={item.title}
                        onClick={() => selectTopic(item)}
                      >
                        <span className={`suggestion-icon ${item.color}`}>
                          <Icon size={19} />
                        </span>
                        <span className="suggestion-copy">
                          <strong>{item.title}</strong>
                          <span>{item.description}</span>
                        </span>
                        <span className="suggestion-arrow">↗</span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="conversation">
              {messages.map((message, index) => {
                const previousUserMessage = messages
                  .slice(0, index)
                  .reverse()
                  .find((item) => item.role === 'user')
                return (
                  <article
                    className={`message-row message-${message.role}`}
                    key={message.id}
                    data-message-id={message.id}
                  >
                    <div
                      className={`avatar message-avatar ${message.role === 'assistant' ? 'avatar-tutor' : 'avatar-user'}`}
                    >
                      {message.role === 'assistant' ? (
                        <Sparkles size={17} />
                      ) : (
                        'B'
                      )}
                    </div>
                    <div className="message-body">
                      <div className="message-meta">
                        <strong>
                          {message.role === 'assistant' ? 'Gia sư Toán' : 'Bạn'}
                        </strong>
                        <time>
                          {new Date(message.createdAt).toLocaleTimeString(
                            'vi-VN',
                            {
                              hour: '2-digit',
                              minute: '2-digit',
                            },
                          )}
                        </time>
                      </div>
                      <div
                        className={`message-content ${message.role === 'user' ? 'user-content' : 'assistant-content'}`}
                      >
                        {message.role === 'assistant' ? (
                          <>
                            <Suspense
                              fallback={
                                <span className="markdown-loading">
                                  Đang hiển thị lời giải...
                                </span>
                              }
                            >
                              <MarkdownMessage content={message.content} />
                            </Suspense>
                            {message.verified && (
                              <div
                                className="verification-badge"
                                aria-label="Đã kiểm chứng bằng SymPy"
                              >
                                <BadgeCheck size={14} />
                                <span>Đã kiểm chứng bằng SymPy</span>
                              </div>
                            )}
                          </>
                        ) : (
                          <>
                            {message.image && (
                              <img
                                className="message-image"
                                src={message.image}
                                alt="Ảnh đề bài đã gửi"
                              />
                            )}
                            <p>{message.content}</p>
                          </>
                        )}
                      </div>
                      {message.role === 'assistant' && (
                        <div className="message-export-actions">
                          <button
                            className="message-export-button"
                            type="button"
                            onClick={() => printContent(message.id)}
                            title="Xuất lời giải này thành PDF"
                          >
                            <Printer size={13} />
                            <span>Xuất lời giải PDF</span>
                          </button>
                        </div>
                      )}
                      {message.role === 'assistant' &&
                        previousUserMessage &&
                        !previousUserMessage.image && (
                          <div className="practice-offer">
                            <span>Muốn làm thử 3 bài tương tự không?</span>
                            <button
                              type="button"
                              onClick={() =>
                                void startPractice(
                                  message.id,
                                  previousUserMessage.content,
                                  message.content,
                                )
                              }
                              disabled={
                                practiceLoadingId !== null || !!message.practice
                              }
                            >
                              {practiceLoadingId === message.id
                                ? 'Đang tạo câu hỏi...'
                                : message.practice
                                  ? 'Đã tạo bài luyện tập'
                                  : 'Tạo 3 câu luyện tập'}
                            </button>
                          </div>
                        )}
                      {message.practice && (
                        <PracticeCard
                          messageId={message.id}
                          practice={message.practice}
                          onAnswerChange={(questionIndex, answer) =>
                            changePracticeAnswer(
                              message.id,
                              questionIndex,
                              answer,
                            )
                          }
                          onSubmit={() => submitPractice(message.id)}
                        />
                      )}
                      {message.role === 'assistant' && mode === 'hint' && (
                        <div className="message-actions">
                          <button
                            type="button"
                            onClick={() =>
                              void sendMessage(
                                'Cho tôi một gợi ý khác để tự làm tiếp, đừng tiết lộ đáp án cuối.',
                              )
                            }
                            disabled={loading}
                          >
                            Cho tôi gợi ý khác
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void sendMessage(
                                'Vui lòng trình bày lời giải đầy đủ cho bài toán vừa rồi.',
                              )
                            }
                            disabled={loading}
                          >
                            Xem lời giải
                          </button>
                        </div>
                      )}
                    </div>
                  </article>
                )
              })}

              {loading && (
                <article className="message-row message-assistant">
                  <div className="avatar message-avatar avatar-tutor">
                    <Sparkles size={17} />
                  </div>
                  <div className="message-body">
                    <div className="message-meta">
                      <strong>Gia sư Toán</strong>
                      <span className="thinking-label">đang suy nghĩ</span>
                    </div>
                    {streamingContent ? (
                      <div className="message-content assistant-content">
                        <Suspense fallback={<span className="markdown-loading">Đang hiển thị lời giải...</span>}>
                          <MarkdownMessage content={streamingContent} />
                        </Suspense>
                      </div>
                    ) : (
                      <div className="typing-indicator" aria-label="Đang tải">
                        <span />
                        <span />
                        <span />
                      </div>
                    )}
                  </div>
                </article>
              )}
              <div ref={bottomRef} />
            </div>
          )}
        </section>

        <footer className="composer-wrap">
          <div className="composer-inner">
            {error && (
              <div className="error-banner" role="alert">
                <CircleAlert size={18} />
                <span>{error}</span>
                {error === EXAM_BUSY_MESSAGE && (
                  <button
                    className="error-retry-button"
                    type="button"
                    onClick={() => void startExam()}
                    disabled={examLoading}
                  >
                    {examLoading ? 'Đang thử lại...' : 'Thử lại'}
                  </button>
                )}
                <button
                  className="icon-button"
                  aria-label="Đóng thông báo"
                  onClick={() => setError(null)}
                >
                  <X size={17} />
                </button>
              </div>
            )}
            {health === 'needs-key' && (
              <div className="setup-hint" role="status">
                Backend đã chạy nhưng chưa có <code>GEMINI_API_KEY</code>.
              </div>
            )}
            {health === 'offline' && (
              <div className="setup-hint" role="status">
                Không kết nối được backend. Hãy chạy server Python ở cổng 8000.
              </div>
            )}

            <form
              className={`composer ${listening ? 'composer-listening' : ''}`}
              onSubmit={handleSubmit}
            >
              <div className="mode-toggle" role="group" aria-label="Chế độ trả lời">
                <button
                  type="button"
                  className={mode === 'full' ? 'mode-option mode-option-active' : 'mode-option'}
                  aria-pressed={mode === 'full'}
                  onClick={() => setMode('full')}
                  disabled={loading}
                >
                  Giải đầy đủ
                </button>
                <button
                  type="button"
                  className={mode === 'hint' ? 'mode-option mode-option-active' : 'mode-option'}
                  aria-pressed={mode === 'hint'}
                  onClick={() => setMode('hint')}
                  disabled={loading}
                >
                  Gợi ý từng bước
                </button>
              </div>
              <textarea
                ref={textareaRef}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onPaste={handlePaste}
                onKeyDown={handleKeyDown}
                placeholder="Nhập câu hỏi hoặc đề bài Toán..."
                rows={1}
                aria-label="Nhập câu hỏi Toán"
                disabled={loading}
              />
              <input
                ref={imageInputRef}
                className="image-input"
                type="file"
                accept="image/*"
                onChange={handleImageChange}
                aria-label="Chọn ảnh đề bài"
                disabled={loading}
              />
              <input
                ref={cameraInputRef}
                className="image-input"
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleImageChange}
                aria-label="Chụp ảnh đề bài"
                disabled={loading}
              />
              {image && (
                <div className="image-preview">
                  <img src={image.dataUrl} alt="Ảnh đề bài đã nén" />
                  <span>Ảnh đề bài đã nén</span>
                  <button
                    className="icon-button image-remove"
                    type="button"
                    aria-label="Gỡ ảnh"
                    onClick={() => setImage(null)}
                    disabled={loading}
                  >
                    <X size={15} />
                  </button>
                </div>
              )}
              <div className="composer-toolbar">
                <div className="composer-hint">
                  <MessageCircle size={14} />
                  <span>
                    <kbd>Enter</kbd> gửi · <kbd>Shift + Enter</kbd> xuống dòng ·
                    dán ảnh bằng <kbd>Ctrl + V</kbd>
                  </span>
                </div>
                <button
                  className={`attach-button ${listening ? 'attach-button-active' : ''}`}
                  type="button"
                  aria-label={listening ? 'Dừng nhập bằng giọng nói' : 'Nhập đề bài bằng giọng nói'}
                  aria-pressed={listening}
                  title={listening ? 'Đang nghe — nhấn để dừng' : 'Nhập bằng giọng nói'}
                  onClick={toggleSpeechInput}
                  disabled={loading}
                >
                  <Mic size={17} />
                </button>
                <button
                  className="attach-button"
                  type="button"
                  aria-label="Đính kèm ảnh đề bài"
                  onClick={() => imageInputRef.current?.click()}
                  disabled={loading}
                >
                  <Paperclip size={17} />
                </button>
                <button
                  className="attach-button"
                  type="button"
                  aria-label="Chụp ảnh đề bài"
                  title="Chụp ảnh đề bài"
                  onClick={() => cameraInputRef.current?.click()}
                  disabled={loading}
                >
                  <Camera size={17} />
                </button>
                <button
                  className="send-button"
                  type="submit"
                  disabled={(!input.trim() && !image) || loading}
                  aria-label="Gửi câu hỏi"
                >
                  {loading ? (
                    <span className="send-spinner" />
                  ) : (
                    <ArrowUp size={19} strokeWidth={2.5} />
                  )}
                </button>
              </div>
            </form>
            {model && (
              <p className="disclaimer">
                <span className="model-label">{model}</span>
              </p>
            )}
          </div>
        </footer>
      </main>
    </div>
  )
}

export default App
