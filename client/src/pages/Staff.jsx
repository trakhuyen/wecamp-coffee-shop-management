// Owner only: staff accounts. Route: /staff
import { useState } from 'react';
import { createStaff, listStaff, updateStaff } from '../api/auth';
import Button from '../components/Button';
import ConfirmDialog from '../components/ConfirmDialog';
import FormField, { inputClass } from '../components/FormField';
import Modal from '../components/Modal';
import PageHeader, { PageBody } from '../components/PageHeader';
import { Card, EmptyState, ErrorState, Spinner } from '../components/States';
import Switch from '../components/Switch';
import { useToast } from '../components/Toast';
import { td, th } from '../components/inventory/ItemTable';
import useAsync from '../hooks/useAsync';
import { formatDate } from '../utils/stock';
import { MIN_PASSWORD, validateAccount } from '../utils/validateAccount';

const EMPTY = { fullName: '', email: '', password: '', canEditInventory: false };

const MODES = {
  add: { title: () => 'Add staff', fields: ['fullName', 'email', 'password'], submit: 'Create account' },
  rename: { title: (staff) => `Rename ${staff.fullName}`, fields: ['fullName'], submit: 'Save name' },
  password: { title: (staff) => `New password for ${staff.fullName}`, fields: ['password'], submit: 'Save password' },
};

/** mode: 'add' (new account), 'rename' or 'password' (for `staff`). */
function StaffForm({ mode, staff, onClose, onSubmit }) {
  const { title, fields, submit: submitLabel } = MODES[mode];
  const isNew = mode === 'add';
  const [form, setForm] = useState({ ...EMPTY, fullName: staff?.fullName ?? '' });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    const nextErrors = Object.fromEntries(Object.entries(validateAccount(form)).filter(([key]) => fields.includes(key)));
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    setSaving(true);
    try {
      await onSubmit({ ...form, fullName: form.fullName.trim(), email: form.email.trim() });
    } catch (err) {
      setErrors(err.code === 'EMAIL_TAKEN' ? { email: err.message } : { form: err.message });
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      size={isNew ? 'md' : 'sm'}
      title={title(staff)}
      subtitle={staff ? staff.email : 'Give the email and temporary password to your staff member.'}
      onClose={saving ? undefined : onClose}
      footer={
        <>
          <Button variant="link" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="staff-form" loading={saving}>
            {submitLabel}
          </Button>
        </>
      }
    >
      <form id="staff-form" onSubmit={submit} className="flex flex-col gap-4" noValidate>
        {fields.includes('fullName') && (
          <FormField id="staff-name" label="Full name" required error={errors.fullName}>
            <input id="staff-name" value={form.fullName} maxLength={100} onChange={set('fullName')} className={inputClass(errors.fullName)} />
          </FormField>
        )}
        {fields.includes('email') && (
          <FormField id="staff-email" label="Email" required error={errors.email}>
            <input id="staff-email" type="email" autoComplete="off" value={form.email} maxLength={150} onChange={set('email')} className={inputClass(errors.email)} />
          </FormField>
        )}
        {fields.includes('password') && (
          // Shown as text on purpose: the owner has to pass it on.
          <FormField id="staff-password" label="Temporary password" required error={errors.password} hint={`At least ${MIN_PASSWORD} characters`}>
            <input id="staff-password" type="text" autoComplete="off" value={form.password} onChange={set('password')} className={inputClass(errors.password)} />
          </FormField>
        )}
        {isNew && (
          <Switch
            label="Can edit inventory"
            checked={form.canEditInventory}
            onChange={(canEditInventory) => setForm((f) => ({ ...f, canEditInventory }))}
          >
            <p className="font-medium text-ink-900">Can edit inventory</p>
            <p className="text-xs text-ink-500">Record stock in and out, adjust counts, and add, edit or delete ingredients. Off means view only.</p>
          </Switch>
        )}
        {errors.form && (
          <p role="alert" className="text-sm font-medium text-out-fg">
            {errors.form}
          </p>
        )}
      </form>
    </Modal>
  );
}

export default function Staff() {
  const toast = useToast();
  const staff = useAsync(() => listStaff(), []);
  const [form, setForm] = useState(null); // null = closed, otherwise { mode, staff? }
  const [locking, setLocking] = useState(null);
  const [busy, setBusy] = useState(false);

  const save = async (body) => {
    if (form.mode === 'add') {
      const created = await createStaff(body);
      toast.success(`Added ${created.fullName}`);
    } else if (form.mode === 'rename') {
      const renamed = await updateStaff(form.staff.id, { fullName: body.fullName });
      toast.success(`${form.staff.fullName} is now ${renamed.fullName}`);
    } else {
      await updateStaff(form.staff.id, { password: body.password });
      toast.success(`New password saved for ${form.staff.fullName}`);
    }
    setForm(null);
    staff.reload();
  };

  const change = async (row, body, message) => {
    setBusy(true);
    try {
      await updateStaff(row.id, body);
      toast.success(message);
      staff.reload();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
      setLocking(null);
    }
  };

  const setActive = (row, isActive) => change(row, { isActive }, `${isActive ? 'Unlocked' : 'Locked'} ${row.fullName}`);
  const setCanEdit = (row, canEditInventory) =>
    change(row, { canEditInventory }, `${row.fullName} ${canEditInventory ? 'can now' : 'can no longer'} edit the inventory`);

  const addButton = (
    <Button icon="plus" onClick={() => setForm({ mode: 'add' })}>
      Add staff
    </Button>
  );
  const rows = staff.data ?? [];

  return (
    <>
      <PageHeader title="Staff" subtitle="Accounts for the people who work in your shop" />
      <PageBody>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-2xl text-sm text-ink-500">
            All staff can view stock and history. Turn on Edit inventory to let someone record stock in and out, adjust counts, and add, edit or delete ingredients.
          </p>
          {addButton}
        </div>
        <Card className="overflow-hidden">
          {staff.error ? (
            <ErrorState error={staff.error} onRetry={staff.reload} />
          ) : !staff.data ? (
            <Spinner />
          ) : rows.length === 0 ? (
            <EmptyState icon="user" title="No staff accounts yet" hint="Add an account for each person who works with your stock." action={addButton} />
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-cream-50">
                  <tr>
                    <th className={th}>Name</th>
                    <th className={th}>Email</th>
                    <th className={th}>Added</th>
                    <th className={th}>Edit inventory</th>
                    <th className={th}>Status</th>
                    <th className={th}>
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cream-200">
                  {rows.map((row) => (
                    <tr key={row.id}>
                      <td className={`${td} font-semibold text-ink-900`}>{row.fullName}</td>
                      <td className={`${td} text-ink-700`}>{row.email}</td>
                      <td className={`${td} text-ink-500`}>{formatDate(row.createdAt)}</td>
                      <td className={td}>
                        <Switch
                          label={`${row.fullName} can edit inventory`}
                          checked={row.canEditInventory}
                          disabled={busy}
                          onChange={(on) => setCanEdit(row, on)}
                        />
                      </td>
                      <td className={td}>
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-medium ${row.isActive ? 'bg-ok-bg text-ok-fg' : 'bg-cream-200 text-ink-500'}`}
                        >
                          {row.isActive ? 'Active' : 'Locked'}
                        </span>
                      </td>
                      <td className={`${td} text-right`}>
                        <div className="flex justify-end gap-1">
                          <Button size="sm" variant="ghost" onClick={() => setForm({ mode: 'rename', staff: row })}>
                            Rename
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setForm({ mode: 'password', staff: row })}>
                            Set password
                          </Button>
                          <Button size="sm" variant="ghost" disabled={busy} onClick={() => (row.isActive ? setLocking(row) : setActive(row, true))}>
                            {row.isActive ? 'Lock' : 'Unlock'}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </PageBody>
      {form && <StaffForm mode={form.mode} staff={form.staff} onClose={() => setForm(null)} onSubmit={save} />}
      <ConfirmDialog
        open={Boolean(locking)}
        title={`Lock ${locking?.fullName ?? ''}?`}
        message="They are signed out and cannot log in until you unlock the account. Their stock history is kept."
        confirmLabel="Lock account"
        loading={busy}
        onConfirm={() => setActive(locking, false)}
        onCancel={() => setLocking(null)}
      />
    </>
  );
}
