import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import { createScene, hitTest, renderFrame } from './draw.js'

export const SeaScene = forwardRef(function SeaScene({ bottles, onPick }, ref) {
  const canvasRef = useRef(null)
  const bottlesRef = useRef(bottles)
  const onPickRef = useRef(onPick)
  const sceneRef = useRef(null)
  bottlesRef.current = bottles
  onPickRef.current = onPick

  useImperativeHandle(ref, () => ({
    expectThrow(id) {
      const scene = sceneRef.current
      if (!scene) return
      scene.incomingId = id
      scene.incomingT = 0
    },
    playLift(id) {
      const scene = sceneRef.current
      if (!scene) return Promise.resolve()
      if (scene.liftResolve) scene.liftResolve()
      return new Promise((resolve) => {
        scene.lift = {
          id,
          t: 0,
          dur: scene.reduced ? 0.22 : 1.05,
          miss: 0,
          splashed: false,
        }
        scene.liftResolve = resolve
      })
    },
  }), [])

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d', { alpha: false })
    const scene = createScene()
    sceneRef.current = scene

    const measure = () => {
      const rect = canvas.getBoundingClientRect()
      const width = Math.max(1, rect.width)
      const height = Math.max(1, rect.height)
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      scene.w = width
      scene.h = height
      scene.dpr = dpr
      scene.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(canvas)

    let frame = 0
    let last = performance.now()
    const loop = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      renderFrame(ctx, scene, bottlesRef.current, now / 1000, dt)
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)

    const pointOf = (event) => {
      const rect = canvas.getBoundingClientRect()
      return { x: event.clientX - rect.left, y: event.clientY - rect.top }
    }
    const onMove = (event) => {
      const point = pointOf(event)
      const blocked = scene.lift || scene.incomingId
      const hit = blocked ? null : hitTest(scene.layout, point.x, point.y)
      scene.hoverId = hit?.id || null
      canvas.style.cursor = hit ? 'pointer' : 'default'
    }
    const onDown = (event) => {
      if (event.button != null && event.button !== 0) return
      const point = pointOf(event)
      if (scene.lift || scene.incomingId) return
      const hit = hitTest(scene.layout, point.x, point.y)
      if (hit) {
        onPickRef.current(hit.id)
        return
      }
      if (point.y > scene.horizon && point.y < scene.h - 112) {
        scene.ripples.push({ x: point.x, y: point.y, r: 3, a: 0.42 })
      }
    }
    canvas.addEventListener('pointermove', onMove)
    canvas.addEventListener('pointerdown', onDown)

    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerdown', onDown)
      if (scene.liftResolve) scene.liftResolve()
      sceneRef.current = null
    }
  }, [])

  return <canvas ref={canvasRef} className="sea" aria-label="海面。点一只瓶子可以捞起。" />
})
