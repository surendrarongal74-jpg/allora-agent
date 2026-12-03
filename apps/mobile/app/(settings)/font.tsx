import { useLingui } from "@lingui/react/macro";
import type { AppFontId } from "@rakazo/ui-tokens";
import { APP_FONTS } from "@rakazo/ui-tokens";
import { useState } from "react";
import { ScrollView, StyleSheet, Text } from "react-native";
import { SettingsGroup, SettingsRow } from "../../components/settings/settings-group";
import { Checkmark } from "../../components/ui/row-accessories";
import { mobileTokens } from "../../lib/appearance/appearance";
import { setAppFont, useAppFont } from "../../lib/fonts/app-font";
import { useSideInsets } from "../../lib/layout/side-insets";
import { native, useThemedStyles } from "../../lib/native/native";

export default function FontScreen() {
  const sideInsets = useSideInsets();
  const { t } = useLingui();
  const font = useAppFont();
  const styles = useThemedStyles(createStyles);
  const [saving, setSaving] = useState<AppFontId | null>(null);
  const [failed, setFailed] = useState(false);

  async function choose(id: AppFontId) {
    if (id === font || saving) return;
    setSaving(id);
    setFailed(false);
    try {
      await setAppFont(id);
    } catch {
      setFailed(true);
    } finally {
      setSaving(null);
    }
  }

  return (
    <ScrollView
      style={[styles.screen, sideInsets]}
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="automatic"
    >
      <SettingsGroup accessibilityLabel={t`Font`}>
        {APP_FONTS.map((option) => {
          const selected = option.id === (saving ?? font);
          const label = option.family ? option.label : t`System`;
          return (
            <SettingsRow
              key={option.id}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ selected, disabled: Boolean(saving) }}
              dimmed={Boolean(saving)}
              disabled={Boolean(saving)}
              onPress={() => void choose(option.id)}
              title={label}
              trailing={selected ? <Checkmark /> : null}
            />
          );
        })}
      </SettingsGroup>
      {failed ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {t`Could not load that font. Check your connection and try again.`}
        </Text>
      ) : null}
    </ScrollView>
  );
}

function createStyles() {
  const tokens = mobileTokens();
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: native.groupedPage },
    content: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 32 },
    error: {
      color: tokens.destructive,
      fontSize: 15,
      paddingHorizontal: 16,
      paddingVertical: 10,
    },
  });
}
