import { ChatMarkdown } from "@rakazo/chat-ui/native";
import type { LegalDocumentKind } from "@rakazo/core";
import { legalDocument } from "@rakazo/core";
import { ScrollView, StyleSheet, Text } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useSideInsets } from "../../lib/layout/side-insets";
import {
  native,
  useMobileTokens,
  useResolvedAppearance,
  useThemedStyles,
} from "../../lib/native/native";
import { useStackedSettings } from "./settings-group";

/** A legal document (Terms of Service or Privacy Policy) as a scrolling settings page; the
 * header carries its title. */
export function LegalDocumentScreen({ kind }: { kind: LegalDocumentKind }) {
  const sideInsets = useSideInsets();
  const tokens = useMobileTokens();
  const colorScheme = useResolvedAppearance();
  const styles = useThemedStyles(createLegalStyles);
  const stacked = useStackedSettings();
  const document = legalDocument(kind);
  return (
    <SafeAreaView edges={["bottom"]} style={styles.screen}>
      <ScrollView
        style={sideInsets}
        contentContainerStyle={[styles.content, stacked && styles.compactContent]}
        contentInsetAdjustmentBehavior="automatic"
      >
        <Text style={styles.date}>{document.effectiveDate}</Text>
        <ChatMarkdown palette={tokens} colorScheme={colorScheme}>
          {document.markdown}
        </ChatMarkdown>
      </ScrollView>
    </SafeAreaView>
  );
}

function createLegalStyles() {
  return StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: native.page,
    },
    content: {
      paddingHorizontal: 20,
      paddingTop: 16,
      paddingBottom: 40,
      gap: 6,
    },
    compactContent: {
      paddingHorizontal: 12,
    },
    date: {
      color: native.secondaryLabel,
      fontSize: 14,
      marginBottom: 12,
    },
  });
}
