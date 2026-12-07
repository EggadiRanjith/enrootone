(function () {
  window.PRESSROOM_TEMPLATES = window.PRESSROOM_TEMPLATES || [];
  var preset = {
  "id": "post-011",
  "number": "011",
  "name": "Flash Breaking Wire",
  "useFor": "Urgent breaking alert with red ticker band",
  "posture": "ticker-band",
  "postureLabel": "Breaking-news ticker band",
  "variant": 0,
  "photoPalette": [
    "#2b1616",
    "#662828",
    "#dc2626"
  ],
  "style": {
    "bg": "#f8f7f4",
    "surface": "#ffffff",
    "ink": "#18181b",
    "muted": "#5e6066",
    "accent": "#c81e1e",
    "accentInk": "#ffffff",
    "line": "#e2e0da",
    "dark": false,
    "font": "serif",
    "badge": "dot",
    "border": "clean",
    "radius": 6
  }
};
  if (!window.PRESSROOM_TEMPLATES.some(function (p) { return p.id === preset.id; })) {
    window.PRESSROOM_TEMPLATES.push(preset);
  }
  window.PRESSROOM_ACTIVE_TEMPLATE = preset;
})();
