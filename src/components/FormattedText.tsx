import { Fragment, memo } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { colors } from '../theme';

/** Renders **bold** spans inside a line. */
function Inline({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return (
    <>
      {parts.map((p, i) => {
        if (p.startsWith('**') && p.endsWith('**') && p.length > 4) {
          return (
            <Text key={i} style={styles.bold}>
              {p.slice(2, -2)}
            </Text>
          );
        }
        if (p.startsWith('`') && p.endsWith('`') && p.length > 2) {
          return (
            <Text key={i} style={styles.inlineCode}>
              {p.slice(1, -1)}
            </Text>
          );
        }
        return <Fragment key={i}>{p}</Fragment>;
      })}
    </>
  );
}

/** Minimal markdown: headings, bullets, numbered lists, bold, inline code, fenced code. */
export const FormattedText = memo(function FormattedText({ text }: { text: string }) {
  const blocks = text.split(/```/);
  return (
    <View style={styles.wrap}>
      {blocks.map((block, bi) => {
        if (bi % 2 === 1) {
          const code = block.replace(/^[a-zA-Z0-9_-]*\n/, '');
          return (
            <View key={bi} style={styles.codeBlock}>
              <Text style={styles.code} selectable>
                {code.trimEnd()}
              </Text>
            </View>
          );
        }
        return block
          .split('\n')
          .filter((line, li, arr) => !(line.trim() === '' && (li === 0 || li === arr.length - 1)))
          .map((line, li) => {
            const key = `${bi}-${li}`;
            const bullet = line.match(/^\s*[-*•]\s+(.*)$/);
            if (bullet) {
              return (
                <View key={key} style={styles.row}>
                  <Text style={styles.text}>{'•'}</Text>
                  <Text style={[styles.text, styles.flex]} selectable>
                    <Inline text={bullet[1]} />
                  </Text>
                </View>
              );
            }
            const numbered = line.match(/^\s*(\d+)[.)]\s+(.*)$/);
            if (numbered) {
              return (
                <View key={key} style={styles.row}>
                  <Text style={styles.text}>{`${numbered[1]}.`}</Text>
                  <Text style={[styles.text, styles.flex]} selectable>
                    <Inline text={numbered[2]} />
                  </Text>
                </View>
              );
            }
            const heading = line.match(/^#{1,6}\s+(.*)$/);
            if (heading) {
              return (
                <Text key={key} style={[styles.text, styles.bold, styles.heading]} selectable>
                  <Inline text={heading[1]} />
                </Text>
              );
            }
            if (line.trim() === '') return <View key={key} style={styles.gap} />;
            return (
              <Text key={key} style={styles.text} selectable>
                <Inline text={line} />
              </Text>
            );
          });
      })}
    </View>
  );
});

const mono = Platform.select({ android: 'monospace', default: 'Courier' });

const styles = StyleSheet.create({
  wrap: { gap: 2 },
  text: { color: colors.text, fontSize: 15, lineHeight: 22 },
  bold: { fontWeight: '700' },
  heading: { marginTop: 4 },
  row: { flexDirection: 'row', gap: 6, paddingLeft: 2 },
  flex: { flex: 1 },
  gap: { height: 8 },
  inlineCode: { fontFamily: mono, backgroundColor: colors.surface, color: colors.text },
  codeBlock: { backgroundColor: colors.surface, borderRadius: 8, padding: 10, marginVertical: 4 },
  code: { fontFamily: mono, color: colors.text, fontSize: 13, lineHeight: 19 },
});
