(function () {
  window.PRESSROOM_TEMPLATES = window.PRESSROOM_TEMPLATES || [];
  var preset = {
  "id": "post-009",
  "number": "009",
  "name": "Official GO & Verdict",
  "useFor": "High Court ruling or official GO summary",
  "posture": "type-first-image-below",
  "postureLabel": "Typography-first, with the image below",
  "variant": 1,
  "photoPalette": [
    "#102624",
    "#1f544f",
    "#0f766e"
  ],
  "style": {
    "bg": "#eef4f3",
    "surface": "#ffffff",
    "ink": "#132423",
    "muted": "#516967",
    "accent": "#0f766e",
    "accentInk": "#ffffff",
    "line": "#cde0de",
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
