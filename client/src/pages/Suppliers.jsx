import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';

import PageHeader, {
  PageBody,
} from '../components/PageHeader';

import Button from '../components/Button';
import DraftBanner from '../components/DraftBanner';
import Modal from '../components/Modal';
import ConfirmDialog from '../components/ConfirmDialog';

import FormField, {
  inputClass,
} from '../components/FormField';

import {
  Card,
  EmptyState,
  ErrorState,
  Spinner,
} from '../components/States';

import { useToast } from '../components/Toast';
import useFormDraft from '../hooks/useFormDraft';

import {
  createSupplier,
  deleteSupplier,
  listSuppliers,
  updateSupplier,
} from '../api/suppliers';

const EMPTY_FORM = {
  name: '',
  contactPerson: '',
  phone: '',
  email: '',
  notes: '',
};

function supplierId(supplier) {
  return supplier?.id ?? supplier?._id;
}

function supplierName(supplier) {
  return (
    supplier?.name ??
    supplier?.supplierName ??
    ''
  );
}

function supplierContactPerson(supplier) {
  return (
    supplier?.contactPerson ??
    supplier?.contact_person ??
    ''
  );
}

function supplierPhone(supplier) {
  return (
    supplier?.phone ??
    supplier?.phoneNumber ??
    ''
  );
}

function supplierEmail(supplier) {
  return supplier?.email ?? '';
}

function supplierNotes(supplier) {
  return supplier?.notes ?? '';
}

function toSupplierFormValues(supplier) {
  if (!supplier) return EMPTY_FORM;
  return {
    name: supplierName(supplier),
    contactPerson: supplierContactPerson(supplier),
    phone: supplierPhone(supplier),
    email: supplierEmail(supplier),
    notes: supplierNotes(supplier),
  };
}

export default function Suppliers() {
  const toast = useToast();

  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] =
    useState(null);

  const [formOpen, setFormOpen] =
    useState(false);

  const [
    editingSupplier,
    setEditingSupplier,
  ] = useState(null);

  const [form, setForm] =
    useState(EMPTY_FORM);

  const [errors, setErrors] =
    useState({});

  const [saving, setSaving] =
    useState(false);

  const [
    deleteTarget,
    setDeleteTarget,
  ] = useState(null);

  const [deleting, setDeleting] =
    useState(false);

  const initialFormValues = useMemo(
    () => toSupplierFormValues(editingSupplier),
    [editingSupplier],
  );

  const { isRestored, clearDraft, discardDraft } =
    useFormDraft({
      formType: 'supplier',
      id: editingSupplier
        ? supplierId(editingSupplier)
        : 'new',
      open: formOpen,
      isReady: formOpen,
      initialValues: initialFormValues,
      values: form,
      setValues: setForm,
      onReset: () => setErrors({}),
    });

  const loadSuppliers =
    useCallback(async () => {
      setLoading(true);
      setLoadError(null);

      try {
        const rows =
          await listSuppliers();

        setSuppliers(rows);
      } catch (error) {
        setLoadError(error);
      } finally {
        setLoading(false);
      }
    }, []);

  useEffect(() => {
    loadSuppliers();
  }, [loadSuppliers]);

  const openAddForm = () => {
    setEditingSupplier(null);
    setErrors({});
    setFormOpen(true);
  };

  const openEditForm = (supplier) => {
    setEditingSupplier(supplier);
    setErrors({});
    setFormOpen(true);
  };

  const closeForm = () => {
    if (saving) return;

    setFormOpen(false);
    setEditingSupplier(null);
    setErrors({});
  };

  const cancelForm = () => {
    if (saving) return;

    clearDraft();
    setFormOpen(false);
    setEditingSupplier(null);
    setForm(EMPTY_FORM);
    setErrors({});
  };

  const handleChange = (event) => {
    const { name, value } =
      event.target;

    setForm((current) => ({
      ...current,
      [name]: value,
    }));

    if (errors[name]) {
      setErrors((current) => ({
        ...current,
        [name]: '',
      }));
    }
  };

  const validate = () => {
    const nextErrors = {};

    if (!form.name.trim()) {
      nextErrors.name =
        'Supplier name is required.';
    }

    if (
      form.email.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
        form.email.trim(),
      )
    ) {
      nextErrors.email =
        'Please enter a valid email address.';
    }

    setErrors(nextErrors);

    return (
      Object.keys(nextErrors).length === 0
    );
  };

  const handleSubmit = async (
    event,
  ) => {
    event.preventDefault();

    if (!validate()) return;

    const payload = {
      name: form.name.trim(),

      contactPerson:
        form.contactPerson.trim(),

      phone: form.phone.trim(),

      email: form.email.trim(),

      notes: form.notes.trim(),
    };

    setSaving(true);

    try {
      if (editingSupplier) {
        await updateSupplier(
          supplierId(editingSupplier),
          payload,
        );

        toast.success(
          `Updated ${form.name.trim()}`,
        );
      } else {
        await createSupplier(payload);

        toast.success(
          `Added ${form.name.trim()}`,
        );
      }

      clearDraft();
      setFormOpen(false);
      setEditingSupplier(null);
      setForm(EMPTY_FORM);
      setErrors({});

      await loadSuppliers();
    } catch (error) {
      if (error?.fields) {
        setErrors(error.fields);
      }

      toast.error(
        error?.message ||
          'Unable to save supplier.',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;

    setDeleting(true);

    try {
      const name =
        supplierName(deleteTarget);

      await deleteSupplier(
        supplierId(deleteTarget),
      );

      setDeleteTarget(null);

      toast.success(
        `Deleted ${name}`,
      );

      await loadSuppliers();
    } catch (error) {
      toast.error(
        error?.message ||
          'Unable to delete supplier.',
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Suppliers"
        subtitle="Manage suppliers used by inventory ingredients."
      />

      <PageBody>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-ink-900">
              Supplier management
            </h2>

            <p className="mt-1 text-sm text-ink-500">
              View, add, edit and
              deactivate suppliers.
            </p>
          </div>

          <Button
            icon="plus"
            onClick={openAddForm}
          >
            Add supplier
          </Button>
        </div>

        <Card className="overflow-hidden">
          {loading ? (
            <Spinner />
          ) : loadError ? (
            <ErrorState
              error={loadError}
              onRetry={loadSuppliers}
            />
          ) : suppliers.length === 0 ? (
            <EmptyState
              icon="truck"
              title="No suppliers yet"
              hint="Add your first supplier to use it when receiving stock."
              action={
                <Button
                  icon="plus"
                  onClick={openAddForm}
                >
                  Add supplier
                </Button>
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full">
                <thead className="border-b border-cream-200 bg-cream-50">
                  <tr>
                    <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-ink-500">
                      Name
                    </th>

                    <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-ink-500">
                      Contact person
                    </th>

                    <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-ink-500">
                      Phone
                    </th>

                    <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-ink-500">
                      Email
                    </th>

                    <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-ink-500">
                      Notes
                    </th>

                    <th className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wide text-ink-500">
                      Actions
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-cream-200">
                  {suppliers.map(
                    (supplier) => (
                      <tr
                        key={supplierId(
                          supplier,
                        )}
                        className="transition hover:bg-cream-50"
                      >
                        <td className="px-5 py-4 text-sm font-semibold text-ink-900">
                          {supplierName(
                            supplier,
                          ) || '—'}
                        </td>

                        <td className="px-5 py-4 text-sm text-ink-600">
                          {supplierContactPerson(
                            supplier,
                          ) || '—'}
                        </td>

                        <td className="px-5 py-4 text-sm text-ink-600">
                          {supplierPhone(
                            supplier,
                          ) || '—'}
                        </td>

                        <td className="px-5 py-4 text-sm text-ink-600">
                          {supplierEmail(
                            supplier,
                          ) || '—'}
                        </td>

                        <td className="px-5 py-4 text-sm text-ink-600">
                          {supplierNotes(
                            supplier,
                          ) || '—'}
                        </td>

                        <td className="px-5 py-4">
                          <div className="flex justify-end gap-2">
                            <Button
                              variant="ghost"
                              onClick={() =>
                                openEditForm(
                                  supplier,
                                )
                              }
                            >
                              Edit
                            </Button>

                            <Button
                              variant="danger"
                              onClick={() =>
                                setDeleteTarget(
                                  supplier,
                                )
                              }
                            >
                              Delete
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ),
                  )}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </PageBody>

      <Modal
        open={formOpen}
        onClose={
          saving
            ? undefined
            : closeForm
        }
        title={
          editingSupplier
            ? 'Edit supplier'
            : 'Add supplier'
        }
        subtitle={
          editingSupplier
            ? 'Update supplier information.'
            : 'Create a supplier for stock receiving and inventory records.'
        }
        footer={
          <>
            <Button
              variant="link"
              onClick={cancelForm}
              disabled={saving}
            >
              Cancel
            </Button>

            <Button
              type="submit"
              form="supplier-form"
              loading={saving}
            >
              {editingSupplier
                ? 'Save changes'
                : 'Add supplier'}
            </Button>
          </>
        }
      >
        <form
          id="supplier-form"
          onSubmit={handleSubmit}
          noValidate
          className="flex flex-col gap-4"
        >
          <DraftBanner
            visible={isRestored}
            onDiscard={discardDraft}
          />
          <FormField
            id="supplier-name"
            label="Supplier name"
            required
            error={errors.name}
          >
            <input
              id="supplier-name"
              name="name"
              value={form.name}
              onChange={handleChange}
              className={inputClass(
                Boolean(errors.name),
              )}
              placeholder="Enter supplier name"
            />
          </FormField>

          <FormField
            id="supplier-contact-person"
            label="Contact person"
            error={
              errors.contactPerson
            }
          >
            <input
              id="supplier-contact-person"
              name="contactPerson"
              value={
                form.contactPerson
              }
              onChange={handleChange}
              className={inputClass(
                Boolean(
                  errors.contactPerson,
                ),
              )}
              placeholder="Enter contact person"
            />
          </FormField>

          <FormField
            id="supplier-phone"
            label="Phone"
            error={errors.phone}
          >
            <input
              id="supplier-phone"
              name="phone"
              value={form.phone}
              onChange={handleChange}
              className={inputClass(
                Boolean(errors.phone),
              )}
              placeholder="Enter phone number"
            />
          </FormField>

          <FormField
            id="supplier-email"
            label="Email"
            error={errors.email}
          >
            <input
              id="supplier-email"
              name="email"
              type="email"
              value={form.email}
              onChange={handleChange}
              className={inputClass(
                Boolean(errors.email),
              )}
              placeholder="supplier@example.com"
            />
          </FormField>

          <FormField
            id="supplier-notes"
            label="Notes"
            error={errors.notes}
          >
            <textarea
              id="supplier-notes"
              name="notes"
              value={form.notes}
              onChange={handleChange}
              rows={3}
              className={`${inputClass(
                Boolean(errors.notes),
              )} resize-none`}
              placeholder="Optional notes"
            />
          </FormField>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(
          deleteTarget,
        )}
        title="Delete supplier?"
        message={
          deleteTarget
            ? `"${supplierName(
                deleteTarget,
              )}" will be removed from the active supplier list.`
            : ''
        }
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() =>
          setDeleteTarget(null)
        }
      />
    </>
  );
}