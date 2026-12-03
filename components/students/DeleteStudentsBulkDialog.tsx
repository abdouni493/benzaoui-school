"use client";

import { useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { AlertTriangle, Trash2 } from "lucide-react";
import { useData } from "@/lib/store/data";
import { useToast } from "@/lib/store/toast";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/SearchInput";
import { confirmsStudentDeletion, DELETE_STUDENT_WORD } from "@/lib/accountDeletion";

/**
 * SUPPRIMER PLUSIEURS ÉLÈVES À LA FOIS — le même garde-fou, en gros.
 *
 * La suppression d'UN élève exige déjà le mot SUPPRIMER (voir
 * `DeleteStudentDialog` : le lecteur de cartes du guichet est un clavier, et
 * une boîte native validée par le badge suivant a déjà fait disparaître des
 * dizaines de fiches). Un geste groupé emporte d'un coup tout l'historique de
 * plusieurs élèves : il passe donc par la même porte, et dit d'abord QUI part.
 */
export function DeleteStudentsBulkDialog({
  ids,
  open,
  onClose,
  onDone,
}: {
  ids: string[];
  open: boolean;
  onClose: () => void;
  /** appelé avec les élèves réellement supprimés */
  onDone?: (deletedIds: string[]) => void;
}) {
  return (
    <Modal open={open} onClose={onClose} title={`Supprimer ${ids.length} élève(s)`}>
      <BulkBody key={ids.join(",")} ids={ids} onClose={onClose} onDone={onDone} />
    </Modal>
  );
}

function BulkBody({
  ids,
  onClose,
  onDone,
}: {
  ids: string[];
  onClose: () => void;
  onDone?: (deletedIds: string[]) => void;
}) {
  const { rows, deleteStudent } = useData(
    useShallow((s) => ({
      rows: ids
        .map((id) => s.students.find((x) => x.id === id))
        .filter((stu): stu is NonNullable<typeof stu> => !!stu)
        .map((stu) => ({
          id: stu.id,
          name: `${stu.firstName} ${stu.lastName}`,
          rfid: stu.rfid,
          balance: stu.balance,
          enrollments: stu.subscriptionIds.length,
        })),
      deleteStudent: s.deleteStudent,
    })),
  );
  const addToast = useToast((s) => s.addToast);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);

  const confirmed = confirmsStudentDeletion(typed);
  const credit = rows.filter((r) => r.balance > 0).reduce((sum, r) => sum + r.balance, 0);
  const debt = rows.filter((r) => r.balance < 0).reduce((sum, r) => sum + -r.balance, 0);

  if (rows.length === 0) {
    return (
      <div className="space-y-4 text-center">
        <p className="text-sm text-muted">Aucun des élèves sélectionnés n&apos;existe plus.</p>
        <Button onClick={onClose}>Fermer</Button>
      </div>
    );
  }

  const submit = async () => {
    if (!confirmed || busy) return;
    setBusy(true);
    // Une fiche à la fois : un refus sur l'une ne doit pas emporter les autres,
    // et le compte rendu dit exactement qui est parti.
    const done: string[] = [];
    const failed: string[] = [];
    for (const row of rows) {
      const res = await deleteStudent(row.id);
      if (res.ok) done.push(row.id);
      else failed.push(row.name);
    }
    setBusy(false);
    if (done.length === 0) {
      addToast({
        type: "danger",
        title: "Suppression refusée",
        message: `Aucun élève n'a été supprimé (${failed.length} refus).`,
      });
      return;
    }
    addToast({
      type: failed.length ? "warning" : "success",
      title: "Élèves supprimés",
      message: failed.length
        ? `${done.length} élève(s) supprimé(s), ${failed.length} en échec : ${failed.slice(0, 3).join(", ")}${
            failed.length > 3 ? "…" : ""
          }`
        : `${done.length} élève(s) supprimé(s).`,
    });
    onDone?.(done);
    onClose();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2 rounded-xl border border-danger/40 bg-danger/10 p-3 text-xs text-danger">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
        <div className="space-y-1">
          <strong className="block">Suppression DÉFINITIVE — aucune annulation possible.</strong>
          <span className="block">
            Chaque fiche part avec tout son historique : présences, transactions, absences facturées et inscriptions.
            Pour qu&apos;un élève ne vienne plus sans perdre son historique, il suffit de le désinscrire de ses
            emplois du temps.
          </span>
        </div>
      </div>

      <div className="space-y-1 rounded-xl border border-line bg-canvas p-3 text-xs">
        <strong className="block text-sm text-ink">{rows.length} élève(s) sélectionné(s)</strong>
        <span className="block text-muted">
          {credit > 0 && <>Crédit perdu : {credit.toLocaleString("fr-FR")} DA · </>}
          {debt > 0 && <>Dette effacée : {debt.toLocaleString("fr-FR")} DA · </>}
          {rows.reduce((sum, r) => sum + r.enrollments, 0)} inscription(s)
        </span>
        <ul className="mt-1.5 max-h-48 space-y-1 overflow-y-auto">
          {rows.map((row) => (
            <li key={row.id} className="flex items-center justify-between gap-2 border-b border-line/60 pb-1">
              <span className="min-w-0 truncate font-semibold capitalize text-ink">{row.name}</span>
              <span className="shrink-0 font-mono text-[10px] text-muted">
                {row.rfid || "—"} ·{" "}
                <strong className={row.balance < 0 ? "text-danger" : "text-success"}>{row.balance} DA</strong>
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="delete-students-confirm" className="block text-xs font-semibold text-muted">
          Pour confirmer, tapez <strong className="text-danger">{DELETE_STUDENT_WORD}</strong> :
        </label>
        <Input
          id="delete-students-confirm"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder={DELETE_STUDENT_WORD}
          autoComplete="off"
          spellCheck={false}
        />
      </div>

      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={onClose} disabled={busy}>
          Annuler
        </Button>
        <Button type="button" variant="danger" onClick={submit} disabled={!confirmed || busy}>
          <Trash2 className="me-1 h-4 w-4" />{" "}
          {busy ? "Suppression…" : `Supprimer ${rows.length} élève(s)`}
        </Button>
      </div>
    </div>
  );
}
