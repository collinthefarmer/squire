import { Logger } from "@utils/logger";
import { SqDisplay } from "@components/sq-display";
import { SqLayer } from "@components/sq-layer";
import { connection } from "./services";
import { SqPalette } from "./components/sq-palette";
import { SqClockPalette } from "./components/sq-clock-palette";
import { SqScrubInput } from "./components/sq-scrub-input";
import { SqLayerHandle } from "./components/sq-layer-handle";
import { SqClockHandle } from "./components/sq-clock-handle";
import { SqGridButton } from "./components/sq-grid-button";
import { SqSettingsPanel } from "./components/sq-settings-panel";
import { SqWorkspace } from "./components/sq-workspace";
import { applyDisplayVars } from "@shared/styles/display-vars";

const logger = new Logger("Master");

applyDisplayVars();

customElements.define("sq-layer", SqLayer);
customElements.define("sq-display", SqDisplay);
customElements.define("sq-palette", SqPalette);
customElements.define("sq-scrub-input", SqScrubInput);
customElements.define("sq-clock-palette", SqClockPalette);
customElements.define("sq-layer-handle", SqLayerHandle);
customElements.define("sq-clock-handle", SqClockHandle);
customElements.define("sq-grid-button", SqGridButton);
customElements.define("sq-settings-panel", SqSettingsPanel);
customElements.define("sq-workspace", SqWorkspace);
document.body.appendChild(document.createElement("sq-workspace"));

connection.connect();
logger.info("Master client initialized");
