import express from 'express'
import { access } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { createContactApp } from './contact.mjs'

const dist = new URL('../dist/', import.meta.url)
await access(new URL('index.html', dist))

const app = express()
app.disable('x-powered-by')
app.use(createContactApp(process.env))
app.use(express.static(fileURLToPath(dist)))
const port = Number(process.env.PORT || 3000)
const host = process.env.HOST || '127.0.0.1'
app.listen(port, host, () => console.log(`Karo listening on http://${host}:${port}`))
