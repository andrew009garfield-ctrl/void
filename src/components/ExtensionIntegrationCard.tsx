import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "./ui/button";
import { CopyableCommand } from "./ui/CopyableCommand";

interface Pairing {
  running: boolean;
  port: number | null;
  token: string;
}

export default function ExtensionIntegrationCard() {
  const { t } = useTranslation();
  const [pairing, setPairing] = useState<Pairing | null>(null);
  const [confirmingReset, setConfirmingReset] = useState(false);

  useEffect(() => {
    window.electronAPI?.extensionBridgeGetPairing?.().then(setPairing);
  }, []);

  const regenerate = useCallback(async () => {
    const next = await window.electronAPI?.extensionBridgeRegenerate?.();
    if (next) setPairing(next);
    setConfirmingReset(false);
  }, []);

  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <h3 className="mb-1 text-sm font-semibold text-foreground">
        {t("integrations.extension.title")}
      </h3>
      <p className="mb-3 text-xs leading-relaxed text-muted-foreground">
        {t("integrations.extension.description")}
      </p>

      {pairing?.running ? (
        <>
          <CopyableCommand label={t("integrations.extension.codeLabel")} command={pairing.token} />
          <ol className="mt-3 list-decimal space-y-1 ps-4 text-xs leading-relaxed text-muted-foreground">
            <li>{t("integrations.extension.step1")}</li>
            <li>{t("integrations.extension.step2")}</li>
            <li>{t("integrations.extension.step3")}</li>
          </ol>
          <div className="mt-3">
            {confirmingReset ? (
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground">
                  {t("integrations.extension.resetWarning")}
                </span>
                <Button size="sm" variant="outline" onClick={regenerate}>
                  {t("integrations.extension.resetConfirm")}
                </Button>
              </div>
            ) : (
              <Button size="sm" variant="outline" onClick={() => setConfirmingReset(true)}>
                {t("integrations.extension.reset")}
              </Button>
            )}
          </div>
        </>
      ) : (
        <p className="text-xs text-muted-foreground">
          {pairing ? t("integrations.extension.notRunning") : t("integrations.extension.loading")}
        </p>
      )}
    </div>
  );
}
