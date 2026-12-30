# Asset visits at full scale

## Try a visit

Use the [full application](../local-backend.md) with an authenticated
account and a finished library model. Open **My assets**, select an object,
then choose **View in my space**. A link to
`/app/assets?assetId=<library-id>&view=ar` opens the same viewer. Sign-in is
still required. The camera starts only after a separate tap.

- **Android** uses Chrome on an ARCore device with Google Play Services for
  AR. Use trusted HTTPS. A plain Wi-Fi address over HTTP does not provide
  a secure context. For local development, [Chrome port forwarding](https://developer.chrome.com/docs/devtools/remote-debugging/local-server/)
  also works with a loopback origin. Keep the frontend and API on the same
  application origin. See [Google's WebXR requirements](https://developers.google.com/ar/develop/webxr/requirements).
- **iPhone** uses Safari and [AR Quick Look](https://developer.apple.com/augmented-reality/quick-look/).
  The browser converts the selected GLB into a USDZ in memory. Launch via
  the viewer to request [fixed scale](https://developer.apple.com/videos/play/wwdc2021/10078/).
  Opening a downloaded file separately can lose the link's scale setting.
- **Other browsers** retain the 3D preview where WebGL is available. The
  viewer can also prepare a USDZ for transfer to an iPhone.

## What to verify on a phone

1. Select the sofa configuration of Couchie Wine. Confirm width, depth
   and height are 200 × 100 × 72 cm. On the floor, use two reference
   marks two metres apart to judge the width. Check from multiple angles.
2. Aim at a clear, textured floor. Check the reticle before placing.
   Android accepts upward-facing hits below the viewer, which can include
   tabletops. Try moving, turning, tracking loss, leaving and reopening.
   The 15-degree buttons require WebXR DOM overlay support. Without the
   overlay, tap again to place and use the system exit control.
3. Switch to the double bed. Its declared dimensions are 200 × 200 × 18 cm.
   Keep estimated dimensions distinct from manufacturer specifications.
   A model at full scale still inherits any errors in its source dimensions.
4. Choose **My 3D design**. Test a saved layout with the matching revision,
   another room and a different movable floor fixture. Compare with the
   original and reopen the same location after viewing the model. Check
   that no project save or asset attachment occurs.
5. Check a denied AR request, an account with no project and a disconnected
   phone. Reconnect before loading another model or the project.

## Boundaries

The viewer accepts a model only when its bounds match all three listed
dimensions within 1 mm and the base is within 1 mm of zero. It never fits
the object to the detected space. The tolerances check file geometry.
Physical placement depends on device tracking. This preview cannot certify
clearances, detect every obstruction or mount objects on walls or ceilings.

Placement uses the local XR reference space or native Quick Look. The app
does not request raw camera frames, geolocation or a scan of the room.
Comparison uses the same revision and configuration. It does not copy an
AR location into project coordinates. The optional project lookup returns
only matches to the caller's own library after checking project access.
The scene preview is discarded when the viewer closes.

## Automated coverage

Run `pnpm --filter @t3-designer/web test`, `node --test tests/integration/api/access-boundary.test.ts`
and `pnpm --filter @t3-designer/web exec playwright test assets.spec.ts asset-visit-webgl.spec.ts --workers=1`.
These cover model validation, pose filtering, placement and layout logic,
library ownership, permission denial, the Quick Look link and a read-only
WebGL trial. They cannot exercise native tracking or confirm scale against
a physical reference.
