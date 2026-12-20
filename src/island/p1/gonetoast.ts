/**
 * 束 R（R9a）：提案を取り下げたときの知らせ（20 字まで）。くわしい一行（card.ts の goneLine）は受け箱の「取り下げ」に残る。
 */
import { t } from '../../i18n';
import { goneWhyText, type Gone } from './card';

export const goneToast = (g: Pick<Gone, 'why'>): string => t(`${goneWhyText(g.why)}ので提案を取り下げ`, `Withdrawn: ${goneWhyText(g.why)}`);
