// Ajustes salvos no navegador (camadas, LEDs, rotacao) extraidos do Reator.html.
const AJUSTES = {
  "jarvis-layer-panel-settings-v1": JSON.stringify({
    "visibility": {
      "layer-1": true,
      "layer-2": true,
      "layer-3": true,
      "layer-4": true,
      "layer-5": true,
      "layer-6": true,
      "core": true,
      "layer-7": true,
      "layer-8": true
    },
    "rotationEnabled": {
      "layer-1": false,
      "layer-2": true,
      "layer-3": true,
      "layer-4": false,
      "layer-5": true,
      "layer-6": false,
      "layer-7": false,
      "layer-8": false,
      "core": false
    },
    "ledEnabled": {
      "layer-4": true,
      "layer-3": false,
      "layer-5": true,
      "layer-6": true,
      "layer-1": false,
      "layer-2": false,
      "layer-7": false,
      "layer-8": false
    },
    "ledColors": {
      "layer-6": "#55dfff",
      "layer-3": "#55dfff",
      "layer-2": "#55dfff",
      "layer-5": "#00fbff",
      "layer-7": "#55dfff",
      "layer-4": "#fafafa",
      "layer-8": "#55dfff",
      "layer-1": "#55dfff"
    },
    "scales": {
      "layer-1": 1.2,
      "layer-2": 1.16,
      "layer-3": 0.96,
      "layer-4": 0.9696,
      "layer-5": 1.08,
      "layer-6": 0.48,
      "layer-7": 1.16,
      "layer-8": 1.16
    },
    "removedIds": []
  }),
  "jarvis-layer-leds-by-state-v1": JSON.stringify({
    "activated": {
      "enabled": {
        "layer-4": true,
        "layer-3": true,
        "layer-5": true,
        "layer-6": true,
        "layer-1": false,
        "layer-2": false,
        "layer-7": false,
        "layer-8": false
      },
      "colors": {
        "layer-6": "#ffffff",
        "layer-3": "#ffffff",
        "layer-2": "#fafafa",
        "layer-5": "#00fbff",
        "layer-7": "#ffffff",
        "layer-4": "#fafafa",
        "layer-8": "#ff0000",
        "layer-1": "#ff0000"
      }
    },
    "working": {
      "enabled": {
        "layer-4": true,
        "layer-3": false,
        "layer-5": true,
        "layer-6": true,
        "layer-1": false,
        "layer-2": false,
        "layer-7": true,
        "layer-8": false
      },
      "colors": {
        "layer-6": "#f90101",
        "layer-3": "#ff0000",
        "layer-2": "#fafafa",
        "layer-5": "#ff0000",
        "layer-7": "#ff0000",
        "layer-4": "#fe0606",
        "layer-8": "#ff0000",
        "layer-1": "#ff0000"
      }
    },
    "rest": {
      "enabled": {
        "layer-4": true,
        "layer-3": false,
        "layer-5": true,
        "layer-6": true,
        "layer-1": false,
        "layer-2": false,
        "layer-7": false,
        "layer-8": false
      },
      "colors": {
        "layer-6": "#55dfff",
        "layer-3": "#55dfff",
        "layer-2": "#fafafa",
        "layer-5": "#00fbff",
        "layer-7": "#55dfff",
        "layer-4": "#fafafa",
        "layer-8": "#55dfff",
        "layer-1": "#55dfff"
      }
    }
  })
};
try { for (const [k, v] of Object.entries(AJUSTES)) localStorage.setItem(k, v); } catch (e) {}
