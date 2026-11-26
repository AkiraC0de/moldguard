import express from "express"
import cookieParser from "cookie-parser"
import cors from "cors"

const app = express()

app.use(express.json({ limit: "100kb" }))
app.use(cookieParser())

app.use(cors({
  credentials: true,
  // Will require future cors validation before DEPLOYMENT.
}))

const port = Number(process.env.PORT ?? 3000)
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error(`PORT must be an integer between 1 and 65535 (got "${process.env.PORT}"). Refusing to start.`)
  process.exit(1)
}

app.listen(port, () => {
  console.log("Backend successfully started at PORT: ", port)
})

