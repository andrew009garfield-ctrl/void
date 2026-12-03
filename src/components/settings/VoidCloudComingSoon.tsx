import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "../../lib/firebase";
import { getCurrentUser } from "../../lib/auth";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { SettingsPanel, SettingsPanelRow, SettingsRow } from "../ui/SettingsSection";

// Void is free with your own keys or local models. The hosted Void Cloud plan
// does not exist yet, so this screen only collects waitlist interest.
export default function VoidCloudComingSoon() {
  const { t } = useTranslation();
  const [joined, setJoined] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const user = getCurrentUser();

  useEffect(() => {
    if (!db || !user) return;
    getDoc(doc(db, "waitlist", user.uid))
      .then((snap) => setJoined(snap.exists()))
      .catch(() => undefined);
  }, [user]);

  const join = async () => {
    if (!db || !user) return;
    setBusy(true);
    setFailed(false);
    try {
      await setDoc(doc(db, "waitlist", user.uid), {
        uid: user.uid,
        email: user.email ?? null,
        plan: "void-cloud-pro",
        createdAt: serverTimestamp(),
      });
      setJoined(true);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="mb-3">
        <h3 className="text-xs font-semibold text-foreground tracking-tight">
          {t("settingsPage.voidPlan.title", { defaultValue: "Plans & billing" })}
        </h3>
        <p className="text-xs text-muted-foreground/80 mt-0.5 leading-relaxed">
          {t("settingsPage.voidPlan.description", {
            defaultValue: "Void is free to use with your own API keys or local models.",
          })}
        </p>
      </div>
      <SettingsPanel>
        <SettingsPanelRow>
          <SettingsRow
            label={t("settingsPage.voidPlan.freeLabel", { defaultValue: "Void (Free)" })}
            description={t("settingsPage.voidPlan.freeDescription", {
              defaultValue:
                "Unlimited dictation and meeting notes with your own keys or local models. No account needed.",
            })}
          >
            <Badge variant="success">
              {t("settingsPage.voidPlan.current", { defaultValue: "Current plan" })}
            </Badge>
          </SettingsRow>
        </SettingsPanelRow>
        <SettingsPanelRow>
          <SettingsRow
            label={t("settingsPage.voidPlan.cloudLabel", { defaultValue: "Void Cloud" })}
            description={t("settingsPage.voidPlan.cloudDescription", {
              defaultValue:
                "Hosted transcription and AI with no keys to manage, plus cloud meeting bot. Coming soon.",
            })}
          >
            <Badge variant="info">{t("common.comingSoon", { defaultValue: "Coming Soon" })}</Badge>
          </SettingsRow>
        </SettingsPanelRow>
        {user && (
          <SettingsPanelRow>
            <SettingsRow
              label={t("settingsPage.voidPlan.waitlistLabel", { defaultValue: "Waitlist" })}
              description={
                failed
                  ? t("settingsPage.voidPlan.waitlistFailed", {
                      defaultValue: "Could not join the waitlist. Try again.",
                    })
                  : t("settingsPage.voidPlan.waitlistDescription", {
                      defaultValue: "Get an email when Void Cloud launches.",
                    })
              }
            >
              <Button size="sm" variant="outline" disabled={joined || busy} onClick={join}>
                {joined
                  ? t("settingsPage.voidPlan.joined", { defaultValue: "You're on the list" })
                  : t("settingsPage.voidPlan.join", { defaultValue: "Join waitlist" })}
              </Button>
            </SettingsRow>
          </SettingsPanelRow>
        )}
      </SettingsPanel>
    </div>
  );
}
