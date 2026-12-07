(function () {
  window.PRESSROOM_TEMPLATES = window.PRESSROOM_TEMPLATES || [];
  var preset = {
  "id": "post-003",
  "number": "003",
  "name": "Weather & Ground Feature",
  "useFor": "Rain, monsoon, or centered field photo",
  "posture": "full-photo-cover",
  "postureLabel": "Full-photo cover with headline at the bottom",
  "variant": 2,
  "photoPalette": [
    "#152922",
    "#265242",
    "#c78946"
  ],
  "style": {
    "bg": "#eff3ef",
    "surface": "#ffffff",
    "ink": "#18241d",
    "muted": "#58685d",
    "accent": "#1e6b4f",
    "accentInk": "#ffffff",
    "line": "#d3ded6",
    "dark": false,
    "font": "serif",
    "badge": "box",
    "border": "clean",
    "radius": 10
  }
};
  if (!window.PRESSROOM_TEMPLATES.some(function (p) { return p.id === preset.id; })) {
    window.PRESSROOM_TEMPLATES.push(preset);
  }
  window.PRESSROOM_ACTIVE_TEMPLATE = preset;
})();
