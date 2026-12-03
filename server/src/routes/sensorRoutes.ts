import express from "express"
import { authenticate } from "../middleware/authenticate.js"
import { generateReading } from "../services/sensorSimulator.js"

export function createSensorRouter() {
  const router = express.Router()

  // Contract: moldguard_sensor_data_format.pdf. Fake source until the hardware backend exists.
  router.get("/:deviceId/reading", authenticate, (request, response) => {
    const deviceId = String(request.params.deviceId ?? "").trim()
    if (!deviceId || deviceId.length > 64) {
      response.status(400).json({ error: "A device id is required" })
      return
    }
    response.json(generateReading(deviceId))
  })

  return router
}
