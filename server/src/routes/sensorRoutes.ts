import express from "express"
import { authenticate } from "../middleware/authenticate.js"
import { createSensorRateLimiter } from "../lib/rateLimiter.js"
import { generateReading } from "../services/sensorSimulator.js"

// The route is a stand-in for a hardware backend. It must not imply that every
// authenticated id is a real device: only ids created by the app's demo/pairing
// flow are simulated. Any other id is unknown, exactly as a real backend would
// answer, instead of fabricating a reading for an arbitrary device.
const KNOWN_DEMO_DEVICE_IDS = new Set(["demo-pod", "demo-pod-living", "demo-pod-bedroom"])
const SIMULATOR_DEVICE_ID = /^(?:demo-)?pod-[a-z0-9][a-z0-9-]*$/

export function isSimulatorDeviceId(deviceId: string): boolean {
  return deviceId.length <= 64
    && (KNOWN_DEMO_DEVICE_IDS.has(deviceId) || SIMULATOR_DEVICE_ID.test(deviceId))
}

export function createSensorRouter() {
  const router = express.Router()
  const rateLimiter = createSensorRateLimiter()

  // Contract: moldguard_sensor_data_format.pdf. Fake source until the hardware backend exists.
  // Authenticate first so the limiter can budget per user rather than per polling IP.
  router.get("/:deviceId/reading", authenticate, rateLimiter, (request, response) => {
    const deviceId = String(request.params.deviceId ?? "").trim()
    if (!deviceId || deviceId.length > 64) {
      response.status(400).json({ error: "A device id is required" })
      return
    }
    if (!isSimulatorDeviceId(deviceId)) {
      response.status(404).json({ error: "Device not found" })
      return
    }
    // A live reading must never be served from an HTTP cache: the app uses the
    // timestamp to decide whether the feed is live or stale.
    response.set("Cache-Control", "no-store")
    response.json(generateReading(deviceId))
  })

  return router
}
