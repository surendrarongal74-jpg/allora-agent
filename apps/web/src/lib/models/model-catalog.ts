import type { ModelCatalogEntry, ModelCredential } from "@allora/contracts";
import type { ConnectedModelChoice } from "@allora/core";
import { connectedModelChoices } from "@allora/core";
import { localizeModelEntry } from "@allora/i18n/model-provider";

export { modelOptionKey, parseModelOptionKey } from "@allora/core";

/** The models the connected credentials can run, as one list for a picker. */
export function connectedModelOptions(
  credentials: ModelCredential[],
  catalog: ModelCatalogEntry[],
): ConnectedModelChoice[] {
  return connectedModelChoices(credentials, catalog.map(localizeModelEntry));
}
