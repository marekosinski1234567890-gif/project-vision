# Vision Object Detection

## Project description

A browser-based computer-vision app for detecting common objects from a webcam or uploaded image. TensorFlow.js and COCO-SSD perform detection locally. An optional OpenRouter integration can create a natural-language scene description after the user explicitly agrees to send the current preview image.

## Technologies used

- HTML, CSS, and JavaScript
- TensorFlow.js and the COCO-SSD object-detection model
- Browser camera APIs (`getUserMedia`), Canvas, and Web Audio
- Node.js serverless function for authenticated OpenRouter requests
- OpenRouter chat completions with an image-capable model

## Installation and configuration

### Requirements

- Node.js 18 or newer for the local server.
- Internet access to load TensorFlow.js, COCO-SSD, and the model assets from the CDN, and to request OpenRouter descriptions.

### Local development

1. Set the server-only variables in `.env.local`:

   ```dotenv
   OPENROUTER_API_KEY=your_rotated_openrouter_key
   OPENROUTER_MODEL=qwen/qwen4-35b-a3b
   ```

   Use an image-capable model available to your OpenRouter account. Keep the key out of HTML and source control; `.env.local` is ignored by `.gitignore`.

2. From the project root, start the local server:

   ```powershell
   node dev-server.js
   ```

3. Open <http://127.0.0.1:8765/>. Keep the terminal running while using the app. Restart the server after changing `.env.local`.

### Production deployment

For Render, create a Blueprint from this repository and use `render.yaml`. The service runs `node dev-server.js`; enter `OPENROUTER_API_KEY` when prompted. The model is set in the Blueprint and can be changed in the Render dashboard. Render's free web service may spin down after inactivity.

Alternatively, deploy to a Node.js serverless host that supports Vercel-style `api/*.js` functions, such as Vercel. The root route is configured in `vercel.json`. Add `OPENROUTER_API_KEY` and `OPENROUTER_MODEL` as server-side environment variables in the hosting dashboard, then redeploy. Serve the app over HTTPS; the browser disables camera access on non-secure origins other than localhost.

## Application features

- Live webcam object detection and image upload (JPEG, PNG, or WebP).
- Bounding boxes, object labels, per-category colors, and confidence scores.
- Adjustable minimum-confidence threshold.
- Optional sound alerts for user-entered object categories.
- Optional AI-generated scene descriptions through OpenRouter.
- Responsive layout with webcam permission and error feedback.

## Security and privacy

- Webcam access is requested only after the user presses **Start camera** and confirms. Camera frames are processed locally for object detection.
- Images are sent to OpenRouter only when the user checks the consent box and requests a scene description. The image is sent through the server endpoint; the API key is read from the server environment and is never placed in browser JavaScript.
- The endpoint requires same-origin requests, enforces HTTPS outside localhost, limits request size, validates image type and contents, and applies a timeout.
- The app does not require an account or collect personal details. It does not persist uploaded images or descriptions in this project. External AI processing is subject to OpenRouter's and the selected model provider's policies.
- Never commit `.env.local`, publish API keys, or paste keys into source files. Revoke any key that has been exposed and replace it.

## Known limitations

- COCO-SSD recognizes a fixed set of common object classes; it may miss objects or produce incorrect labels and confidence scores.
- Local image uploads are limited to JPEG, PNG, or WebP, 8 MB, and 12 megapixels. The image sent for AI description is resized and must fit the server endpoint's size limit.
- Camera access requires HTTPS or localhost and browser permission. Performance depends on the device, browser, and graphics support.
- AI descriptions require a valid OpenRouter key, a vision-capable model, available provider capacity/credits, and an internet connection. Descriptions can be inaccurate.
- The serverless description endpoint has no user-account authentication or built-in per-user rate limit. For a public deployment, configure hosting-provider rate limits/quotas and monitor usage.

## AI tools and coding assistants used

- Copilot SDK in VS Code was used as the coding assistant to implement and document the project.
- TensorFlow.js with COCO-SSD provides local object detection.
- OpenRouter provides optional remote scene descriptions using the model configured in `OPENROUTER_MODEL`.
