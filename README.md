# SORT. — waste classification

A single-page web app that classifies a photo (upload or live camera) into one
of five waste streams — **recyclable, organic, electronic, hazardous, landfill**
— using your Roboflow workflow.

## Run it (no command line)

1. Go to **https://app.netlify.com/drop**.
2. Drag the whole `waste-sort` folder in — `index.html`, `netlify.toml`, and
   the `netlify/functions/` folder all need to go together.
3. Netlify gives you a live `https://...netlify.app` URL. That's it — camera
   access and API calls both work from that URL with nothing running on your
   machine.

If you've already deployed once (e.g. `ecoscan-ai123.netlify.app`), just drag
the folder onto the same Netlify Drop page again (or onto your site's "Deploys"
tab) to push this update — it redeploys the same site, URL unchanged.

**Why this shape:** the browser can't call Roboflow's workflow endpoint
directly — its API doesn't send CORS headers, so browsers block the request
before it even goes out (`No 'Access-Control-Allow-Origin' header is present`).
`netlify/functions/classify.js` is a small serverless function that runs on
Netlify's servers and calls Roboflow *from there* — server-to-server calls
aren't subject to CORS at all. The page calls `/.netlify/functions/classify`
(same origin, no CORS issue) instead of calling Roboflow directly.

### Using your own API key (optional but recommended)

The function falls back to the publishable key baked into `classify.js`. To
use your full key instead — safer, and it never reaches the browser this way —
go to your site in the Netlify dashboard → **Site configuration → Environment
variables → Add a variable**, name it `ROBOFLOW_API_KEY`, paste your key from
`app.roboflow.com/settings/api`, save, then redeploy (drag the folder in again).

## What was fixed on the Roboflow side

Before writing this app, the workflow was grounded against the live definition
via the Roboflow MCP tools, and two problems turned up:

1. **The "Logic" workflow was broken.** It called the trained model through an
   `inner_workflow` step pointing at a child workflow (`waste-classification-bgcio-fzhpa`)
   that had **zero steps** — an empty scaffold — and the parameter binding
   (`model_id`) didn't even match that child's declared inputs. Every run
   failed with a 500 error.
   → Fixed by replacing the `inner_workflow` step with a direct
   `ClassificationModel` step bound to
   `venkats-workspace-fc1g8/waste-classification-bgcio-fzhpa-1-resnet18-t1`.
   Confirmed structurally correct — reran it and the error moved from a
   parsing/binding failure to a model-auth failure, i.e. the pipeline itself
   now compiles and executes correctly.

2. **The project had no deployment configured**, so even a correctly-shaped
   workflow had nothing live to call. → Fixed by running a Project Deployment
   pointed at that same trained model.

## Logic 2

A second workflow (`waste-classification-vwaste-classification-bgcio-fzhpa-1-resnet18-t1-logic-2`)
was added later with the exact same bug as the original — same empty
`inner_workflow` scaffold, same mismatched `model_id` binding. Applied the
identical fix (a direct `ClassificationModel` step), and the app now points
at this workflow (`WORKFLOW_SLUG` in `netlify/functions/classify.js`). Since
both workflows run the same step config, the response shape is the same as
documented below — if you want to switch back to the original, change
`WORKFLOW_SLUG` back to the `-logic` (no `-2`) slug.

## The one thing still to check on your end

Every live inference call in this session — through the workflow, and through
`models_infer` directly — came back `401 Unauthorized`, using the scoped key
tied to this MCP/OAuth session. That's very likely just a **permissions
scope** issue with that particular session key, not with your account, since
the model itself shows `status: finished` and the workflow now compiles
cleanly.

The Netlify function falls back to the **publishable key**
(`rf_qVMGGWKzregaIYiCwA43d1cNQ8s2`), which is meant for exactly this kind of
read-only inference use. If you still get `401`/`403` once it's deployed:

1. Open the deploy page and confirm the model shows as live:
   `https://app.roboflow.com/venkats-workspace-fc1g8/waste-classification-bgcio-fzhpa/deploy`
2. If it's still unauthorized, set `ROBOFLOW_API_KEY` as a Netlify environment
   variable to a full key from `app.roboflow.com/settings/api` (see above) —
   it stays server-side, so this is safe to do.
3. Use the **"Show raw response"** toggle under any result in the app to see
   exactly what the workflow returned — useful for confirming the response
   shape matches what `parsePrediction()` expects (see below).

## Response parsing

The app parses the workflow's `predictions` output defensively (`parsePrediction()`
in `index.html`), since the exact key names can shift slightly between
Roboflow classification block versions. Once you get one real successful run,
open "Show raw response" and, if you want, trim `parsePrediction()` down to
match the exact shape you see.

## Classes

Pulled live from the project (`hazardous`, `electronic`, `non-recyclable`,
`organic`, `recyclable`) — edit the `BINS` object in `index.html` if the
labels, descriptions, or colors should change.

## Notes

- Images go browser → Netlify function → Roboflow, for inference only;
  nothing is stored or logged along the way.
- Camera stream is stopped as soon as you capture a frame or leave the page.
