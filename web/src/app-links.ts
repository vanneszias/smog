/** Which links open in the iPhone app. The values are in docs/moving.md. */
export const appLinks = {
  applinks: {
    details: [
      {
        appIDs: ["96XKP6MU2A.be.zias.smog"],
        // The first one that fits counts. The app has no page for notes.
        components: [
          { "/": "/gestures/*/*", exclude: true },
          { "/": "/gestures/*" },
        ],
      },
    ],
  },
};
