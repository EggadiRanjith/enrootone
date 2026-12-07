(function () {
  window.PRESSROOM_TEMPLATES = window.PRESSROOM_TEMPLATES || [];
  var preset = {
  "id": "post-015",
  "number": "015",
  "name": "Citizen Service Advisory",
  "useFor": "Public health, exams, or welfare notice",
  "posture": "public-service-card",
  "postureLabel": "Public-service information card",
  "variant": 2,
  "photoPalette": [
    "#122136",
    "#1e3d6b",
    "#2563eb"
  ],
  "style": {
    "bg": "#f3f6fa",
    "surface": "#ffffff",
    "ink": "#111b2b",
    "muted": "#54657d",
    "accent": "#1d4ed8",
    "accentInk": "#ffffff",
    "line": "#d3deee",
    "dark": false,
    "font": "sans",
    "badge": "pill",
    "border": "hairline",
    "radius": 10
  }
};
  if (!window.PRESSROOM_TEMPLATES.some(function (p) { return p.id === preset.id; })) {
    window.PRESSROOM_TEMPLATES.push(preset);
  }
  window.PRESSROOM_ACTIVE_TEMPLATE = preset;
})();
