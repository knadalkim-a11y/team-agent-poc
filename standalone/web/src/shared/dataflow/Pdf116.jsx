import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import worker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

GlobalWorkerOptions.workerSrc = worker

// Render only the requested page. Neither a document URL nor interactive annotations
// are handed to the browser, and PDF bytes live only while this preview is mounted.
export default function Pdf116({ file }) {
  const canvas = useRef()
  const [doc, setDoc] = useState(null),
    [number, go] = useState(1),
    [error, fail] = useState(false)
  useEffect(() => {
    let cancelled = false,
      task
    async function open() {
      const data = await file.arrayBuffer()
      if (cancelled) return
      task = getDocument({
        data,
        disableFontFace: true,
        useSystemFonts: true,
        useWasm: false,
        enableXfa: false,
        isEvalSupported: false,
        maxImageSize: 16_000_000,
        stopAtErrors: true,
      })
      const pdf = await task.promise
      if (!cancelled) setDoc(pdf)
    }
    open().catch(() => {
      if (!cancelled) fail(true)
    })
    return () => {
      cancelled = true
      task?.destroy().catch(() => {})
    }
  }, [file])
  useEffect(() => {
    if (!doc || error) return
    let cancelled = false,
      task
    async function draw() {
      const page = await doc.getPage(number)
      if (cancelled) return
      const base = page.getViewport({ scale: 1 })
      const viewport = page.getViewport({ scale: Math.min(1600 / base.width, 2200 / base.height) })
      const target = canvas.current
      target.width = Math.ceil(viewport.width)
      target.height = Math.ceil(viewport.height)
      task = page.render({ canvas: target, viewport, annotationMode: 0 })
      await task.promise
    }
    draw().catch(() => {
      if (!cancelled) fail(true)
    })
    return () => {
      cancelled = true
      task?.cancel()
    }
  }, [doc, number, error])
  if (error)
    return <small role="alert">PDF 미리보기를 열 수 없습니다. 원본 파일을 내려받아 확인하세요.</small>
  if (!doc) return <small role="status">PDF를 여는 중입니다.</small>
  return (
    <div className="pdf116">
      <canvas ref={canvas} key={number} aria-label={file.name + ' ' + number + '쪽'} />
      {doc.numPages > 1 && (
        <div>
          <button aria-label="이전 쪽" disabled={number === 1} onClick={() => go(number - 1)}>
            <ChevronLeft />
          </button>
          {number} / {doc.numPages}
          <button aria-label="다음 쪽" disabled={number === doc.numPages} onClick={() => go(number + 1)}>
            <ChevronRight />
          </button>
        </div>
      )}
    </div>
  )
}
