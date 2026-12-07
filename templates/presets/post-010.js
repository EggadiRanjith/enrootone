(function () {
  window.PRESSROOM_TEMPLATES = window.PRESSROOM_TEMPLATES || [];
  var preset = {
  "id": "post-010",
  "number": "010",
  "name": "Obsidian Executive Brief",
  "useFor": "Dark typography-first analysis",
  "posture": "type-first-image-below",
  "postureLabel": "Typography-first, with the image below",
  "variant": 0,
  "photoPalette": [
    "#17171c",
    "#2d2e38",
    "#eab308"
  ],
  "style": {
    "bg": "#121316",
    "surface": "#1b1d22",
    "ink": "#f5f5f4",
    "muted": "#a1a4ad",
    "accent": "#e5a93c",
    "accentInk": "#14120c",
    "line": "#2d3038",
    "dark": true,
    "font": "sans",
    "badge": "bar",
    "border": "accent-top",
    "radius": 10
  }
};
  if (!window.PRESSROOM_TEMPLATES.some(function (p) { return p.id === preset.id; })) {
    window.PRESSROOM_TEMPLATES.push(preset);
  }
  window.PRESSROOM_ACTIVE_TEMPLATE = preset;
})();
