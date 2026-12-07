(function () {
  window.PRESSROOM_TEMPLATES = window.PRESSROOM_TEMPLATES || [];
  var preset = {
  "id": "post-012",
  "number": "012",
  "name": "Live Civic & Transit Wire",
  "useFor": "Metro, traffic, or power/weather alert",
  "posture": "ticker-band",
  "postureLabel": "Breaking-news ticker band",
  "variant": 1,
  "photoPalette": [
    "#0f1d2e",
    "#1c3c61",
    "#2563eb"
  ],
  "style": {
    "bg": "#0e1726",
    "surface": "#162338",
    "ink": "#f1f5fa",
    "muted": "#9cb1ca",
    "accent": "#2563eb",
    "accentInk": "#ffffff",
    "line": "#253959",
    "dark": true,
    "font": "sans",
    "badge": "pill",
    "border": "clean",
    "radius": 8
  }
};
  if (!window.PRESSROOM_TEMPLATES.some(function (p) { return p.id === preset.id; })) {
    window.PRESSROOM_TEMPLATES.push(preset);
  }
  window.PRESSROOM_ACTIVE_TEMPLATE = preset;
})();
