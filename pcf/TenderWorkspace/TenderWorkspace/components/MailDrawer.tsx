import * as React from "react";
import {
    Badge, Button, DrawerBody, DrawerHeader, DrawerHeaderTitle, Link, OverlayDrawer, Spinner, Tab, TabList, Text, makeStyles, tokens
} from "@fluentui/react-components";
import { Dismiss20Regular } from "./icons";
import { Contract, MailItem, Partner, TenderApi } from "../api";
import { MailSummary, formatMailDate } from "../logic";
import { Texts } from "../strings";

type Filter = "all" | "replies" | "unanswered";

interface Props {
    tx: Texts; api: TenderApi; partners: Partner[]; contracts: Contract[]; mails: MailItem[]; summary: Record<string, MailSummary>;
    /** Only this partner's thread; null = all partners on the opportunity. */
    partnerId: string | null;
    onClose: () => void; onError: (e: unknown) => void;
}

const useStyles = makeStyles({
    group: { marginBottom: "14px" },
    groupHead: { display: "flex", alignItems: "center", gap: "8px", padding: "4px 0", borderBottom: `1px solid ${tokens.colorNeutralStroke2}`, marginBottom: "6px" },
    groupName: { flexGrow: 1, minWidth: 0 },
    muted: { color: tokens.colorNeutralForeground3, fontSize: tokens.fontSizeBase200 },
    card: { borderRadius: tokens.borderRadiusMedium, padding: "6px 10px", marginBottom: "6px", border: `1px solid ${tokens.colorNeutralStroke2}` },
    out: { backgroundColor: tokens.colorNeutralBackground1, marginRight: "48px" },
    inc: { backgroundColor: tokens.colorPaletteGreenBackground1, border: `1px solid ${tokens.colorPaletteGreenBorder1}`, marginLeft: "48px" },
    cardHead: { display: "flex", gap: "8px", alignItems: "baseline", flexWrap: "wrap" },
    subject: { fontWeight: tokens.fontWeightSemibold, flexGrow: 1, minWidth: 0 },
    actions: { display: "flex", gap: "10px", marginTop: "4px" },
    body: { width: "100%", height: "320px", border: `1px solid ${tokens.colorNeutralStroke2}`, borderRadius: tokens.borderRadiusMedium, backgroundColor: "#fff", marginTop: "6px" },
    empty: { padding: "16px 0", color: tokens.colorNeutralForeground3 }
});

export const MailDrawer: React.FC<Props> = ({ tx, api, partners, contracts, mails, summary, partnerId, onClose, onError }) => {
    const styles = useStyles();
    const [filter, setFilter] = React.useState<Filter>("all");
    const single = partnerId ? partners.find(p => p.id === partnerId) : undefined;

    const groups = (partnerId ? partners.filter(p => p.id === partnerId) : partners)
        .map(p => {
            const s = summary[p.id];
            let items = mails.filter(m => m.partnerId === p.id);
            if (filter === "replies") items = items.filter(m => m.incoming);
            if (filter === "unanswered" && (!s || s.answered || s.sent === 0)) items = [];
            return { partner: p, summary: s, items };
        })
        .filter(g => g.items.length > 0)
        // newest activity first
        .sort((a, b) => (b.summary?.lastDate ?? "").localeCompare(a.summary?.lastDate ?? ""));

    const contractName = (id: string) => contracts.find(c => c.id === id)?.name ?? "";

    return (
        <OverlayDrawer open position="end" size="large" onOpenChange={(_e, d) => { if (!d.open) onClose(); }}>
            <DrawerHeader>
                <DrawerHeaderTitle action={<Button appearance="subtle" icon={<Dismiss20Regular />} aria-label={tx.t("close")} onClick={onClose} />}>
                    {single ? tx.t("mailsTitleOne", single.name) : tx.t("mailsTitle")}
                </DrawerHeaderTitle>
                <TabList size="small" selectedValue={filter} onTabSelect={(_e, d) => setFilter(d.value as Filter)}>
                    <Tab value="all">{tx.t("filterAll")}</Tab>
                    <Tab value="replies">{tx.t("filterReplies")}</Tab>
                    <Tab value="unanswered">{tx.t("filterUnanswered")}</Tab>
                </TabList>
            </DrawerHeader>
            <DrawerBody>
                {groups.length === 0 && <Text className={styles.empty}>{mails.length === 0 ? tx.t("noMails") : tx.t("noMailsFilter")}</Text>}
                {groups.map(g => (
                    <div key={g.partner.id} className={styles.group}>
                        {!single && (
                            <div className={styles.groupHead}>
                                <div className={styles.groupName}>
                                    <Text weight="semibold">{g.partner.name}</Text>{" "}
                                    <span className={styles.muted}>{contractName(g.partner.contractId)}</span>
                                </div>
                                {g.summary && <span className={styles.muted}>{tx.t("mailsSummary", g.summary.sent, g.summary.replies)}</span>}
                                {g.summary?.answered
                                    ? <Badge appearance="filled" color="success">{tx.t("replyBadge", formatMailDate(g.summary.lastReply, tx.isDanish))}</Badge>
                                    : g.summary && g.summary.sent > 0 && <Badge appearance="outline" color="warning">{tx.t("noReply")}</Badge>}
                            </div>
                        )}
                        {g.items.map(m => <MailCard key={m.id} tx={tx} api={api} mail={m} onError={onError} startOpen={!!single && m === g.items[g.items.length - 1]} />)}
                    </div>
                ))}
            </DrawerBody>
        </OverlayDrawer>
    );
};

/** One mail as a "chat bubble": sent mails left, replies right (green). The body is loaded on demand into a sandboxed frame. */
const MailCard: React.FC<{ tx: Texts; api: TenderApi; mail: MailItem; startOpen: boolean; onError: (e: unknown) => void }> =
    ({ tx, api, mail: m, startOpen, onError }) => {
        const styles = useStyles();
        const [open, setOpen] = React.useState(startOpen);
        const [body, setBody] = React.useState<string | null>(null);

        React.useEffect(() => {
            if (!open || body !== null) return;
            api.mailBody(m.id).then(setBody).catch(e => { onError(e); setOpen(false); });
        }, [open, body, api, m.id, onError]);

        return (
            <div className={`${styles.card} ${m.incoming ? styles.inc : styles.out}`}>
                <div className={styles.cardHead}>
                    <Badge appearance="tint" color={m.incoming ? "success" : "brand"} size="small">{m.incoming ? tx.t("mailReply") : tx.t("mailSent")}</Badge>
                    <Text className={styles.subject}>{m.subject}</Text>
                    <span className={styles.muted} title={m.status}>{formatMailDate(m.date, tx.isDanish, true)}</span>
                </div>
                <div className={styles.muted}>
                    {m.incoming ? tx.t("mailFrom", m.from) : tx.t("mailTo", m.to)}
                    {m.attachments > 0 ? ` · 📎 ${tx.t("mailAttachments", m.attachments)}` : ""}
                    {!m.incoming && m.status && !/sent|sendt/i.test(m.status) ? ` · ${m.status}` : ""}
                </div>
                <div className={styles.actions}>
                    <Link as="button" onClick={() => setOpen(!open)}>{open ? tx.t("hideMail") : tx.t("showMail")}</Link>
                    <Link href={`main.aspx?pagetype=entityrecord&etn=email&id=${m.id}`} target="_blank">{tx.t("openMail")}</Link>
                </div>
                {open && (body === null
                    ? <Spinner size="tiny" />
                    // sandbox without permissions: no scripts, forms or navigation from (external) mail HTML
                    : <iframe className={styles.body} sandbox="" srcDoc={`<base target="_blank"><div style="font-family:Segoe UI,sans-serif;font-size:13px">${body}</div>`} title={m.subject} />)}
            </div>
        );
    };
