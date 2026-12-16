import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { ScreenContainer } from "@/components/screen-container";
import { OutlineButton } from "@/components/aira-ui";
import { exportExcelAdministratorAccounts } from "@/lib/finance/report-export";
import { getUserFacingError } from "@/lib/user-facing-error";
import { trpc } from "@/lib/trpc";

type AccountStatus = "active" | "disabled" | "blocked" | "closing" | "blacklisted";
type AccountActionStatus = Exclude<AccountStatus, "closing">;
type AccountCard = { id: number; username: string; status: AccountStatus; isVerified?: boolean; createdByAdministrator?: boolean };

const statusLabel: Record<AccountStatus, string> = { active: "Aktif", disabled: "Nonaktif", blocked: "Diblokir", closing: "Penutupan 30 hari", blacklisted: "Blacklist" };

export default function AdministratorAccountsScreen() {
  const params = useLocalSearchParams<{ username?: string; password?: string }>();
  const username = String(params.username ?? "");
  const password = String(params.password ?? "");
  const [query, setQuery] = useState("");
  const [showBlacklist, setShowBlacklist] = useState(false);
  const accounts = trpc.manualAccount.adminList.useQuery({ username, password, query: query.trim() || undefined }, { enabled: Boolean(username && password), retry: false });
  const adminUpdate = trpc.manualAccount.adminUpdate.useMutation({ onSuccess: () => { void accounts.refetch(); } });
  const revokeSessions = trpc.manualAccount.adminRevokeSessions.useMutation({ onSuccess: () => { void accounts.refetch(); } });
  const busy = adminUpdate.isPending || revokeSessions.isPending;

  const toggleVerify = (account: AccountCard) => {
    void adminUpdate.mutateAsync({ username, password, accountId: account.id, isVerified: !account.isVerified }).catch(() => Alert.alert("Verify belum berubah", "Periksa koneksi administrator lalu coba lagi."));
  };

  const toggleAdminCreated = (account: AccountCard) => {
    void adminUpdate.mutateAsync({ username, password, accountId: account.id, createdByAdministrator: !account.createdByAdministrator }).catch(() => Alert.alert("Label belum berubah", "Periksa koneksi administrator lalu coba lagi."));
  };

  const changeStatus = (account: AccountCard, status: AccountActionStatus, title: string, detail: string, success: string) => {
    Alert.alert(title, detail, [
      { text: "Batal", style: "cancel" },
      {
        text: title,
        style: status === "blacklisted" || status === "blocked" || status === "disabled" ? "destructive" : "default",
        onPress: () => {
          void adminUpdate.mutateAsync({ username, password, accountId: account.id, status })
            .then(() => Alert.alert("Berhasil", success))
            .catch((error) => Alert.alert("Status belum berubah", getUserFacingError(error, "Periksa akses administrator dan koneksi server lalu coba lagi.")));
        },
      },
    ]);
  };

  const revokeAllSessions = (account: AccountCard) => {
    Alert.alert("Cabut semua sesi?", `Semua perangkat @${account.username} akan diminta login kembali. Status dan data akun tidak diubah.`, [
      { text: "Batal", style: "cancel" },
      {
        text: "Cabut sesi",
        style: "destructive",
        onPress: () => {
          void revokeSessions.mutateAsync({ username, password, accountId: account.id })
            .then(() => Alert.alert("Berhasil", `Semua sesi @${account.username} sudah dicabut.`))
            .catch((error) => Alert.alert("Sesi belum dicabut", getUserFacingError(error, "Periksa akses administrator dan koneksi server lalu coba lagi.")));
        },
      },
    ]);
  };

  const visible = useMemo(() => (accounts.data ?? []).filter((account) => showBlacklist ? account.status === "blacklisted" : account.status !== "blacklisted"), [accounts.data, showBlacklist]);

  return <ScreenContainer edges={["top", "bottom", "left", "right"]} containerClassName="bg-black"><ScrollView contentContainerStyle={styles.page}>
    <View style={styles.header}><Pressable onPress={() => router.back()} style={styles.iconButton}><MaterialIcons name="arrow-back" size={20} color="#58ff9a" /></Pressable><View style={styles.flex}><Text style={styles.overline}>ADMIN VAIRA · MANAJEMEN</Text><Text style={styles.title}>Daftar Akun</Text></View><Text style={styles.count}>{visible.length}</Text></View>
    <Text style={styles.detail}>Semua tombol status akun tersedia di sini. Setiap perubahan memerlukan konfirmasi administrator dan dicatat pada riwayat audit.</Text>
    <TextInput value={query} onChangeText={setQuery} placeholder="Cari nama, username, ID, email, WhatsApp" placeholderTextColor="#438d61" style={styles.input} />
    <View style={styles.toolbar}><OutlineButton label={showBlacklist ? "Akun biasa" : "Blacklist"} icon={showBlacklist ? "people" : "block"} onPress={() => setShowBlacklist((value) => !value)} /><OutlineButton label="Ekspor Excel" icon="download" onPress={() => { if (!accounts.data?.length) { Alert.alert("Belum ada data", "Tidak ada akun untuk diekspor."); return; } void exportExcelAdministratorAccounts(accounts.data).catch(() => Alert.alert("Ekspor gagal", "Periksa penyimpanan lalu coba lagi.")); }} /></View>
    {accounts.isLoading ? <Text style={styles.detail}>Memuat akun…</Text> : visible.length ? visible.map((account) => <View key={account.id} style={styles.card}>
      <View style={styles.identity}><Text style={styles.name}>{account.fullName}</Text><Text numberOfLines={1} style={styles.meta}>@{account.username} · ID {account.publicId ?? `#${account.id}`}</Text><Text numberOfLines={1} style={styles.meta}>{account.phone} · {statusLabel[account.status as AccountStatus] ?? account.status}</Text><Text style={styles.createdAt}>Dibuat: {new Date(account.createdAt).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "medium" })}</Text>{account.createdByAdministrator ? <Text style={styles.adminCreatedLabel}>Akun dibuat oleh administrator</Text> : null}</View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.actions}>
        <Pressable accessibilityLabel={`Kelola akun ${account.username}`} onPress={() => router.push({ pathname: "/administrator-account-edit", params: { username, password, accountId: String(account.id) } } as never)} style={styles.manage}><MaterialIcons name={account.status === "blacklisted" ? "restore" : "edit"} size={17} color="#07130b" /><Text style={styles.manageText}>{account.status === "blacklisted" ? "Pulihkan" : "Kelola"}</Text></Pressable>
        {account.status === "blocked" ? <StatusButton label="Buka blokir" icon="lock-open" tone="success" disabled={busy} onPress={() => changeStatus(account, "active", "Buka blokir pengguna?", `Akun @${account.username} akan dapat login kembali.`, `Blokir @${account.username} berhasil dibuka.`)} /> : account.status === "disabled" || account.status === "closing" ? <StatusButton label="Aktifkan" icon="check-circle" tone="success" disabled={busy} onPress={() => changeStatus(account, "active", "Aktifkan akun?", `Akun @${account.username} akan diaktifkan kembali.`, `Akun @${account.username} berhasil diaktifkan.`)} /> : account.status === "active" ? <StatusButton label="Blokir" icon="block" tone="danger" disabled={busy} onPress={() => changeStatus(account, "blocked", "Blokir pengguna?", `Akun @${account.username} akan diblokir dan seluruh sesi login aktifnya dicabut.`, `@${account.username} berhasil diblokir. Semua sesi lama sudah dicabut.`)} /> : null}
        {account.status === "active" || account.status === "blocked" ? <StatusButton label="Nonaktifkan" icon="person-off" tone="warning" disabled={busy} onPress={() => changeStatus(account, "disabled", "Nonaktifkan akun?", `Akun @${account.username} tidak dapat login sampai diaktifkan kembali.`, `@${account.username} berhasil dinonaktifkan.`)} /> : null}
        {account.status !== "blacklisted" ? <StatusButton label="Blacklist" icon="delete-forever" tone="danger" disabled={busy} onPress={() => changeStatus(account, "blacklisted", "Blacklist akun?", `Akun @${account.username} akan masuk blacklist dan seluruh sesi login aktifnya dicabut.`, `@${account.username} masuk blacklist.`)} /> : <StatusButton label="Pulihkan" icon="restore" tone="success" disabled={busy} onPress={() => changeStatus(account, "active", "Pulihkan akun?", `Akun @${account.username} akan dipulihkan menjadi aktif.`, `@${account.username} berhasil dipulihkan.`)} />}
        <StatusButton label="Cabut sesi" icon="logout" tone="neutral" disabled={busy} onPress={() => revokeAllSessions(account)} />
        <Pressable accessibilityLabel={account.createdByAdministrator ? `Cabut label akun dibuat administrator ${account.username}` : `Tandai akun dibuat administrator ${account.username}`} onPress={() => toggleAdminCreated(account)} disabled={busy} style={[styles.originButton, account.createdByAdministrator && styles.originButtonActive]}><MaterialIcons name={account.createdByAdministrator ? "admin-panel-settings" : "person-add-alt-1"} size={15} color={account.createdByAdministrator ? "#07130b" : "#58ff9a"} /><Text style={[styles.originText, account.createdByAdministrator && styles.originTextActive]}>{account.createdByAdministrator ? "Dibuat admin" : "Tandai admin"}</Text></Pressable>
        <Pressable accessibilityLabel={account.isVerified ? `Cabut verify ${account.username}` : `Beri verify ${account.username}`} onPress={() => toggleVerify(account)} disabled={busy} style={[styles.verifyButton, account.isVerified && styles.verifyButtonActive]}><MaterialIcons name={account.isVerified ? "verified" : "verified-user"} size={16} color={account.isVerified ? "#0b3d22" : "#58ff9a"} /><Text style={[styles.verifyText, account.isVerified && styles.verifyTextActive]}>{account.isVerified ? "Cabut" : "Verify"}</Text></Pressable>
      </ScrollView>
    </View>) : <Text style={styles.detail}>{showBlacklist ? "Belum ada akun blacklist." : "Belum ada akun yang sesuai."}</Text>}
    <Pressable onPress={() => router.back()} style={styles.backLink}><Text style={styles.backText}>Kembali ke Administrator</Text></Pressable>
  </ScrollView></ScreenContainer>;
}

function StatusButton({ label, icon, tone, disabled, onPress }: { label: string; icon: keyof typeof MaterialIcons.glyphMap; tone: "danger" | "warning" | "success" | "neutral"; disabled?: boolean; onPress: () => void }) {
  const palette = { danger: { borderColor: "#ff806f", color: "#ffb4a9" }, warning: { borderColor: "#f7c86e", color: "#f7c86e" }, success: { borderColor: "#58ff9a", color: "#bfffcf" }, neutral: { borderColor: "#6f8e7a", color: "#b6cbbb" } }[tone];
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled} style={[styles.statusButton, { borderColor: palette.borderColor }, disabled && styles.disabled]}><MaterialIcons name={icon} size={15} color={palette.color} /><Text style={[styles.statusText, { color: palette.color }]}>{label}</Text></Pressable>;
}

const styles = StyleSheet.create({ page: { backgroundColor: "#020805", gap: 12, minHeight: "100%", padding: 18 }, flex: { flex: 1, minWidth: 0 }, header: { alignItems: "center", flexDirection: "row", gap: 10 }, iconButton: { alignItems: "center", borderColor: "#2c9f59", borderRadius: 10, borderWidth: 1, height: 38, justifyContent: "center", width: 38 }, overline: { color: "#76f29b", fontFamily: "monospace", fontSize: 10, fontWeight: "800" }, title: { color: "#effff4", fontSize: 23, fontWeight: "900", marginTop: 3 }, count: { color: "#58ff9a", fontSize: 22, fontWeight: "900" }, detail: { color: "#9cc5aa", fontSize: 12, lineHeight: 18 }, input: { backgroundColor: "#07170d", borderColor: "#2c9f59", borderRadius: 9, borderWidth: 1, color: "#ecfff1", minHeight: 44, paddingHorizontal: 12 }, toolbar: { flexDirection: "row", flexWrap: "wrap", gap: 8 }, actions: { alignItems: "center", flexDirection: "row", flexWrap: "nowrap", gap: 6, paddingRight: 2 }, statusButton: { alignItems: "center", borderRadius: 9, borderWidth: 1, flexDirection: "row", gap: 4, paddingHorizontal: 9, paddingVertical: 8 }, statusText: { fontSize: 10, fontWeight: "900" }, disabled: { opacity: 0.45 }, verifyButton: { alignItems: "center", borderColor: "#58ff9a", borderRadius: 9, borderWidth: 1, flexDirection: "row", gap: 4, paddingHorizontal: 9, paddingVertical: 8 }, verifyButtonActive: { backgroundColor: "#58ff9a" }, verifyText: { color: "#bfffcf", fontSize: 10, fontWeight: "900" }, verifyTextActive: { color: "#0b3d22" }, originButton: { alignItems: "center", borderColor: "#58ff9a", borderRadius: 9, borderWidth: 1, flexDirection: "row", gap: 4, paddingHorizontal: 9, paddingVertical: 8 }, originButtonActive: { backgroundColor: "#58ff9a" }, originText: { color: "#bfffcf", fontSize: 10, fontWeight: "900" }, originTextActive: { color: "#07130b" }, adminCreatedLabel: { alignSelf: "flex-start", backgroundColor: "#1d5a37", borderColor: "#58ff9a", borderRadius: 7, borderWidth: 1, color: "#bfffcf", fontSize: 10, fontWeight: "900", marginTop: 5, overflow: "hidden", paddingHorizontal: 7, paddingVertical: 4 }, card: { alignItems: "stretch", backgroundColor: "#07170d", borderColor: "#27663d", borderRadius: 13, borderWidth: 1, flexDirection: "column", gap: 10, padding: 12 }, identity: { minWidth: 0, width: "100%" }, name: { color: "#eaffef", fontSize: 14, fontWeight: "900" }, meta: { color: "#9cc5aa", fontSize: 11, marginTop: 3 }, createdAt: { color: "#76c991", fontSize: 10, fontWeight: "700", marginTop: 5 }, manage: { alignItems: "center", backgroundColor: "#58ff9a", borderRadius: 9, flexDirection: "row", gap: 5, paddingHorizontal: 10, paddingVertical: 9 }, manageText: { color: "#07130b", fontSize: 11, fontWeight: "900" }, backLink: { alignItems: "center", borderColor: "#2c9f59", borderRadius: 10, borderWidth: 1, marginTop: 8, padding: 12 }, backText: { color: "#bfffcf", fontWeight: "800" } });
