import ModeSelect from "../common/ModeSelect";

import { tr } from "../../../i18n";

/** Futbol X0X: the common mode screen; playing alone fills the daily grid. */
export default function X0XModeSelect({ onPick }) {
  return <ModeSelect friends onPick={onPick} texts={{ solo: tr("Günün cədvəlini doldur") }} />;
}
