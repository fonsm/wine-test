// User-facing texts of the editor, German and English.
// Loaded into i18next as the "editor" namespace (see src/i18n/index.ts).

export interface EditorMessages {
  addText: string;
  defaultText: string;
  undo: string;
  redo: string;
  delete: string;
  canvasLabel: string;
  canvasHelp: string;
  layers: string;
  noLayers: string;
  imageLayer: string;
  shapeLayer: string;
  emptyText: string;
  properties: string;
  noSelection: string;
  fontGroups: { serif: string; 'sans-serif': string; cursive: string };
  curveHint: string;
  graphicLayer: string;
  graphics: { title: string; category: string; hint: string };
  useAsBackground: string;
  fields: {
    text: string;
    font: string;
    fontSize: string;
    letterSpacing: string;
    curve: string;
    color: string;
    align: string;
    bold: string;
    italic: string;
    x: string;
    y: string;
    width: string;
    height: string;
    rotation: string;
  };
  align: { left: string; center: string; right: string };
  order: { title: string; forward: string; backward: string; front: string; back: string };
  labelSize: {
    title: string;
    preset: string;
    custom: string;
    width: string;
    height: string;
    range: string;
  };
  collar: {
    title: string;
    enable: string;
    hint: string;
    text: string;
    background: string;
  };
  licences: string;
  licencesTitle: string;
  licencesIntro: string;
  licencesLoading: string;
  licencesFailed: string;
  licencesClose: string;
}

const en: EditorMessages = {
  addText: 'Add text',
  defaultText: 'Your text',
  undo: 'Undo',
  redo: 'Redo',
  delete: 'Delete',
  canvasLabel: 'Label',
  canvasHelp:
    'Drag elements to move them, use the handles to resize and rotate. With the keyboard: arrow keys move the selected element (Shift: 10 mm), Delete removes it, Ctrl+Z undoes, Ctrl+Shift+Z redoes.',
  layers: 'Layers',
  noLayers: 'No elements yet. Add text or an image.',
  imageLayer: 'Image',
  shapeLayer: 'Shape',
  emptyText: 'Empty text',
  properties: 'Properties',
  noSelection: 'Select an element on the label or in the layer list to edit it.',
  fields: {
    text: 'Text',
    font: 'Font',
    fontSize: 'Size (pt)',
    letterSpacing: 'Letter spacing (%)',
    curve: 'Curve (°)',
    color: 'Colour',
    align: 'Alignment',
    bold: 'Bold',
    italic: 'Italic',
    x: 'X (mm)',
    y: 'Y (mm)',
    width: 'Width (mm)',
    height: 'Height (mm)',
    rotation: 'Rotation (°)',
  },
  align: { left: 'Left', center: 'Centre', right: 'Right' },
  order: {
    title: 'Layer order',
    forward: 'Forward',
    backward: 'Backward',
    front: 'To front',
    back: 'To back',
  },
  labelSize: {
    title: 'Label size',
    preset: '{{width}} × {{height}} mm',
    custom: 'Custom size',
    width: 'Label width (mm)',
    height: 'Label height (mm)',
    range:
      'Each side between {{min}} and {{max}} mm. Elements keep their place relative to the centre.',
  },
  collar: {
    title: 'Collar label',
    enable: 'Add a collar label',
    hint: 'A band around the neck, printed with your label. It starts with your label’s text and colours.',
    text: 'Collar text',
    background: 'Collar background colour',
  },
  fontGroups: { serif: 'Serif', 'sans-serif': 'Sans serif', cursive: 'Script and handwriting' },
  curveHint:
    'A curved text is one line: 90° arches it up, −90° bends it down, 360° makes a circle.',
  graphicLayer: 'Graphic',
  graphics: {
    title: 'Graphics',
    category: 'Kind of graphic',
    hint: 'Drag a graphic onto the label, or choose it to place it in the middle.',
  },
  useAsBackground: 'Use as background',
  licences: 'Licences',
  licencesTitle: 'Third-party software and fonts',
  licencesIntro:
    'This app is built with the following open-source software and fonts. Their licences ask for these notices to be shown.',
  licencesLoading: 'Loading the notices…',
  licencesFailed: 'The notices could not be loaded. Check the connection and try again.',
  licencesClose: 'Close',
};

const de: EditorMessages = {
  addText: 'Text hinzufügen',
  defaultText: 'Ihr Text',
  undo: 'Rückgängig',
  redo: 'Wiederholen',
  delete: 'Löschen',
  canvasLabel: 'Etikett',
  canvasHelp:
    'Ziehen Sie Elemente, um sie zu verschieben. Mit den Anfassern ändern Sie Größe und Drehung. Mit der Tastatur: Pfeiltasten verschieben das ausgewählte Element (Umschalt: 10 mm), Entf löscht es, Strg+Z macht rückgängig, Strg+Umschalt+Z wiederholt.',
  layers: 'Ebenen',
  noLayers: 'Noch keine Elemente. Fügen Sie Text oder ein Bild hinzu.',
  imageLayer: 'Bild',
  shapeLayer: 'Form',
  emptyText: 'Leerer Text',
  properties: 'Eigenschaften',
  noSelection:
    'Wählen Sie ein Element auf dem Etikett oder in der Ebenenliste aus, um es zu bearbeiten.',
  fields: {
    text: 'Text',
    font: 'Schriftart',
    fontSize: 'Größe (pt)',
    letterSpacing: 'Laufweite (%)',
    curve: 'Bogen (°)',
    color: 'Farbe',
    align: 'Ausrichtung',
    bold: 'Fett',
    italic: 'Kursiv',
    x: 'X (mm)',
    y: 'Y (mm)',
    width: 'Breite (mm)',
    height: 'Höhe (mm)',
    rotation: 'Drehung (°)',
  },
  align: { left: 'Links', center: 'Zentriert', right: 'Rechts' },
  order: {
    title: 'Ebenenreihenfolge',
    forward: 'Nach vorne',
    backward: 'Nach hinten',
    front: 'Ganz nach vorne',
    back: 'Ganz nach hinten',
  },
  labelSize: {
    title: 'Etikettengröße',
    preset: '{{width}} × {{height}} mm',
    custom: 'Eigene Größe',
    width: 'Etikettenbreite (mm)',
    height: 'Etikettenhöhe (mm)',
    range: 'Jede Seite zwischen {{min}} und {{max}} mm. Elemente behalten ihre Lage zur Mitte.',
  },
  collar: {
    title: 'Halsetikett',
    enable: 'Halsetikett hinzufügen',
    hint: 'Ein Band um den Flaschenhals, gedruckt mit Ihrem Etikett. Es übernimmt Text und Farben Ihres Etiketts.',
    text: 'Text des Halsetiketts',
    background: 'Hintergrundfarbe des Halsetiketts',
  },
  fontGroups: {
    serif: 'Serifenschriften',
    'sans-serif': 'Serifenlose Schriften',
    cursive: 'Schreib- und Handschriften',
  },
  curveHint:
    'Ein Text im Bogen steht in einer Zeile: 90° wölbt ihn nach oben, −90° nach unten, 360° ergibt einen Kreis.',
  graphicLayer: 'Grafik',
  graphics: {
    title: 'Grafiken',
    category: 'Art der Grafik',
    hint: 'Ziehen Sie eine Grafik auf das Etikett, oder wählen Sie sie, um sie in die Mitte zu setzen.',
  },
  useAsBackground: 'Als Hintergrund verwenden',
  licences: 'Lizenzen',
  licencesTitle: 'Software und Schriften von Dritten',
  licencesIntro:
    'Diese App ist mit der folgenden Open-Source-Software und diesen Schriften gebaut. Deren Lizenzen verlangen, dass diese Hinweise gezeigt werden.',
  licencesLoading: 'Die Hinweise werden geladen …',
  licencesFailed:
    'Die Hinweise konnten nicht geladen werden. Prüfen Sie die Verbindung und versuchen Sie es erneut.',
  licencesClose: 'Schließen',
};

export const editorMessages = { en, de } as const;
