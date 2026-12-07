(function () {
  window.PRESSROOM_TEMPLATES = window.PRESSROOM_TEMPLATES || [];
  var preset = {
  "id": "post-017",
  "number": "017",
  "name": "Heritage & Culture Frame",
  "useFor": "Festivals, temples, cinema, or arts frame",
  "posture": "framed-photo-panel",
  "postureLabel": "Framed photo with a separate story panel",
  "variant": 0,
  "photoPalette": [
    "#24181c",
    "#54303b",
    "#b45309"
  ],
  "style": {
    "bg": "#faf6ef",
    "surface": "#ffffff",
    "ink": "#1f1914",
    "muted": "#6e6156",
    "accent": "#b45309",
    "accentInk": "#ffffff",
    "line": "#e6dbcc",
    "dark": false,
    "font": "serif",
    "badge": "pill",
    "border": "clean",
    "radius": 12
  }
};
  if (!window.PRESSROOM_TEMPLATES.some(function (p) { return p.id === preset.id; })) {
    window.PRESSROOM_TEMPLATES.push(preset);
  }
  window.PRESSROOM_ACTIVE_TEMPLATE = preset;
})();
