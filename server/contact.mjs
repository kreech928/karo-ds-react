import express from 'express'
import nodemailer from 'nodemailer'
import { contactFormEnabled } from '../src/contact-settings.js'

const mailbox = 'kontakt@karonaukajazdy.pl'
const addressPattern = /^[^\s@,<>;:"()\\]+@[a-z0-9.-]+\.[a-z]{2,}$/i
const interval = 10 * 60 * 1000

export function createContactApp(env, transport = env.SMTP_PASSWORD ? nodemailer.createTransport({
  host: env.SMTP_HOST || 'smtp.mail.ovh.net',
  port: 465,
  secure: true,
  auth: { user: mailbox, pass: env.SMTP_PASSWORD },
  connectionTimeout: 8000,
  greetingTimeout: 8000,
  socketTimeout: 12000,
}) : null) {
  const app = express()
  app.disable('x-powered-by')
  const attempts = new Map()
  let total = 0
  let resetAt = 0

  app.use('/api/contact', (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    if (req.method !== 'POST') return res.set('Allow', 'POST').sendStatus(405)
    if (!contactFormEnabled) return res.sendStatus(503)
    if (!req.is('application/json')) return res.sendStatus(415)
    const origin = req.get('Origin')
    if (origin && URL.parse(origin)?.host !== req.get('Host')) return res.sendStatus(403)
    next()
  })

  app.post('/api/contact', express.json({ limit: '8kb' }), async (req, res) => {
    const { name, email, message } = req.body ?? {}
    if (typeof name !== 'string' || typeof email !== 'string' || typeof message !== 'string' ||
        !name.trim() || name.length > 60 || email.length > 254 || !addressPattern.test(email.trim()) ||
        !message.trim() || message.length > 600) return res.sendStatus(400)
    if (!transport) return res.sendStatus(503)

    const now = Date.now()
    if (now >= resetAt) {
      attempts.clear()
      total = 0
      resetAt = now + interval
    }
    const client = req.ip
    const count = attempts.get(client) ?? 0
    if (count >= 5 || total >= 30) return res.set('Retry-After', String(Math.ceil((resetAt - now) / 1000))).sendStatus(429)
    attempts.set(client, count + 1)
    total++

    try {
      await transport.sendMail({
        from: mailbox,
        to: mailbox,
        replyTo: email.trim(),
        subject: 'Wiadomość z formularza KARO Nauka Jazdy',
        text: `Imię: ${name.trim()}\nE-mail: ${email.trim()}\n\n${message.trim()}`,
      })
      res.sendStatus(204)
    } catch (error) {
      console.error('Contact SMTP failed:', error.code || error.name)
      res.sendStatus(502)
    }
  })

  app.use('/api/contact', (error, req, res, next) => {
    if (error.status === 413 || error.status === 400) return res.sendStatus(error.status)
    next(error)
  })

  return app
}
