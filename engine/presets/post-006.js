(function () {
  window.PRESSROOM_TEMPLATES = window.PRESSROOM_TEMPLATES || [];
  var preset = {
  "id": "post-006",
  "number": "006",
  "name": "Prime Evening Masthead",
  "useFor": "Top headline dispatch with charcoal masthead",
  "posture": "dark-masthead-photo",
  "postureLabel": "Dark newsroom masthead above the photo",
  "variant": 0,
  "photoPalette": [
    "#1f1814",
    "#473222",
    "#d97706"
  ],
  "style": {
    "bg": "#171412",
    "surface": "#221d19",
    "ink": "#faf6f0",
    "muted": "#bfb2a4",
    "accent": "#e08e26",
    "accentInk": "#14100c",
    "line": "#382f27",
    "dark": true,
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
