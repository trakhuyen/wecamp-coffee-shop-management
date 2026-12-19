import { useCallback, useEffect, useState } from 'react';
import PageHeader, { PageBody } from '../components/PageHeader';
import { Card } from '../components/States';
import {
  createSupplier,
  deleteSupplier,
  listSuppliers,
  updateSupplier,
} from '../api/suppliers';

const EMPTY_FORM = {
  name: '',
  phone: '',
  email: '',
  address: '',
};

function supplierId(supplier) {
  return supplier?.id ?? supplier?._id;
}

function supplierName(supplier) {
  return supplier?.name ?? supplier?.supplierName ?? '';
}

function supplierPhone(supplier) {
  return supplier?.phone ?? supplier?.phoneNumber ?? '';
}

function supplierEmail(supplier) {
  return supplier?.email ?? '';
}

function supplierAddress(supplier) {
  return supplier?.address ?? '';
}

export default function Suppliers() {
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [toast, setToast] = useState(null);

  const loadSuppliers = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError('');

      const rows = await listSuppliers();
      setSuppliers(rows);
    } catch (error) {
      setLoadError(error.message || 'Unable to load suppliers.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSuppliers();
  }, [loadSuppliers]);

  useEffect(() => {
    if (!toast) return undefined;

    const timer = setTimeout(() => {
      setToast(null);
    }, 3000);

    return () => clearTimeout(timer);
  }, [toast]);

  function showToast(message, type = 'success') {
    setToast({
      message,
      type,
    });
  }

  function openAddForm() {
    setEditingSupplier(null);
    setForm(EMPTY_FORM);
    setErrors({});
    setFormOpen(true);
  }

  function openEditForm(supplier) {
    setEditingSupplier(supplier);

    setForm({
      name: supplierName(supplier),
      phone: supplierPhone(supplier),
      email: supplierEmail(supplier),
      address: supplierAddress(supplier),
    });

    setErrors({});
    setFormOpen(true);
  }

  function closeForm() {
    if (saving) return;

    setFormOpen(false);
    setEditingSupplier(null);
    setForm(EMPTY_FORM);
    setErrors({});
  }

  function handleChange(event) {
    const { name, value } = event.target;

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
  }

  function validate() {
    const nextErrors = {};

    if (!form.name.trim()) {
      nextErrors.name = 'Supplier name is required.';
    }

    if (
      form.email.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())
    ) {
      nextErrors.email = 'Email is not valid.';
    }

    setErrors(nextErrors);

    return Object.keys(nextErrors).length === 0;
  }

  async function handleSubmit(event) {
    event.preventDefault();

    if (!validate()) {
      return;
    }

    const payload = {
      name: form.name.trim(),
      phone: form.phone.trim(),
      email: form.email.trim(),
      address: form.address.trim(),
    };

    try {
      setSaving(true);

      if (editingSupplier) {
        await updateSupplier(
          supplierId(editingSupplier),
          payload
        );

        showToast('Supplier updated successfully.');
      } else {
        await createSupplier(payload);

        showToast('Supplier created successfully.');
      }

      setFormOpen(false);
      setEditingSupplier(null);
      setForm(EMPTY_FORM);

      await loadSuppliers();
    } catch (error) {
      if (error.fields) {
        setErrors(error.fields);
      }

      showToast(
        error.message || 'Unable to save supplier.',
        'error'
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;

    try {
      setDeleting(true);

      await deleteSupplier(supplierId(deleteTarget));

      setDeleteTarget(null);

      showToast('Supplier deleted successfully.');

      await loadSuppliers();
    } catch (error) {
      showToast(
        error.message || 'Unable to delete supplier.',
        'error'
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <PageHeader title="Suppliers" />

      <PageBody>
        <div className="mb-5 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Supplier management
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Manage suppliers used by inventory items.
            </p>
          </div>

          <button
            type="button"
            onClick={openAddForm}
            className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90"
          >
            + Add supplier
          </button>
        </div>

        <Card>
          {loading && (
            <div className="py-12 text-center text-sm text-slate-500">
              Loading suppliers...
            </div>
          )}

          {!loading && loadError && (
            <div className="py-10 text-center">
              <p className="text-sm font-medium text-red-600">
                {loadError}
              </p>

              <button
                type="button"
                onClick={loadSuppliers}
                className="mt-4 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Try again
              </button>
            </div>
          )}

          {!loading &&
            !loadError &&
            suppliers.length === 0 && (
              <div className="py-12 text-center">
                <p className="text-base font-semibold text-slate-800">
                  No suppliers yet
                </p>

                <p className="mt-1 text-sm text-slate-500">
                  Add your first supplier to get started.
                </p>

                <button
                  type="button"
                  onClick={openAddForm}
                  className="mt-4 rounded-lg bg-brand-700 px-4 py-2 text-sm font-semibold text-white"
                >
                  Add supplier
                </button>
              </div>
            )}

          {!loading &&
            !loadError &&
            suppliers.length > 0 && (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200">
                  <thead className="bg-slate-50">
                    <tr>
                      <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Name
                      </th>

                      <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Phone
                      </th>

                      <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Email
                      </th>

                      <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Address
                      </th>

                      <th className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-500">
                        Actions
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100 bg-white">
                    {suppliers.map((supplier) => (
                      <tr
                        key={supplierId(supplier)}
                        className="hover:bg-slate-50"
                      >
                        <td className="whitespace-nowrap px-5 py-4 text-sm font-semibold text-slate-900">
                          {supplierName(supplier) || '-'}
                        </td>

                        <td className="whitespace-nowrap px-5 py-4 text-sm text-slate-600">
                          {supplierPhone(supplier) || '-'}
                        </td>

                        <td className="whitespace-nowrap px-5 py-4 text-sm text-slate-600">
                          {supplierEmail(supplier) || '-'}
                        </td>

                        <td className="px-5 py-4 text-sm text-slate-600">
                          {supplierAddress(supplier) || '-'}
                        </td>

                        <td className="whitespace-nowrap px-5 py-4 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              openEditForm(supplier)
                            }
                            className="mr-3 text-sm font-semibold text-brand-700 hover:underline"
                          >
                            Edit
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget(supplier)
                            }
                            className="text-sm font-semibold text-red-600 hover:underline"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
        </Card>
      </PageBody>

      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h2 className="text-lg font-semibold text-slate-900">
                {editingSupplier
                  ? 'Edit supplier'
                  : 'Add supplier'}
              </h2>

              <button
                type="button"
                onClick={closeForm}
                disabled={saving}
                className="text-2xl leading-none text-slate-400 hover:text-slate-600"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSubmit}>
              <div className="space-y-4 px-6 py-5">
                <div>
                  <label
                    htmlFor="supplier-name"
                    className="mb-1 block text-sm font-medium text-slate-700"
                  >
                    Supplier name
                    <span className="ml-1 text-red-500">
                      *
                    </span>
                  </label>

                  <input
                    id="supplier-name"
                    name="name"
                    value={form.name}
                    onChange={handleChange}
                    className={`w-full rounded-lg border px-3 py-2 text-sm outline-none ${
                      errors.name
                        ? 'border-red-500 focus:ring-2 focus:ring-red-100'
                        : 'border-slate-300 focus:border-brand-700 focus:ring-2 focus:ring-brand-100'
                    }`}
                    placeholder="Enter supplier name"
                  />

                  {errors.name && (
                    <p className="mt-1 text-xs text-red-600">
                      {errors.name}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="supplier-phone"
                    className="mb-1 block text-sm font-medium text-slate-700"
                  >
                    Phone
                  </label>

                  <input
                    id="supplier-phone"
                    name="phone"
                    value={form.phone}
                    onChange={handleChange}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-700 focus:ring-2 focus:ring-brand-100"
                    placeholder="Enter phone number"
                  />
                </div>

                <div>
                  <label
                    htmlFor="supplier-email"
                    className="mb-1 block text-sm font-medium text-slate-700"
                  >
                    Email
                  </label>

                  <input
                    id="supplier-email"
                    name="email"
                    type="email"
                    value={form.email}
                    onChange={handleChange}
                    className={`w-full rounded-lg border px-3 py-2 text-sm outline-none ${
                      errors.email
                        ? 'border-red-500 focus:ring-2 focus:ring-red-100'
                        : 'border-slate-300 focus:border-brand-700 focus:ring-2 focus:ring-brand-100'
                    }`}
                    placeholder="supplier@example.com"
                  />

                  {errors.email && (
                    <p className="mt-1 text-xs text-red-600">
                      {errors.email}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="supplier-address"
                    className="mb-1 block text-sm font-medium text-slate-700"
                  >
                    Address
                  </label>

                  <textarea
                    id="supplier-address"
                    name="address"
                    value={form.address}
                    onChange={handleChange}
                    rows={3}
                    className="w-full resize-none rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-700 focus:ring-2 focus:ring-brand-100"
                    placeholder="Enter address"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 border-t border-slate-200 px-6 py-4">
                <button
                  type="button"
                  onClick={closeForm}
                  disabled={saving}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving
                    ? 'Saving...'
                    : editingSupplier
                      ? 'Save changes'
                      : 'Add supplier'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-semibold text-slate-900">
              Delete supplier?
            </h2>

            <p className="mt-2 text-sm leading-6 text-slate-600">
              Are you sure you want to delete{' '}
              <strong>
                {supplierName(deleteTarget)}
              </strong>
              ? This supplier will no longer appear in the
              active supplier list.
            </p>

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {deleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div
          className={`fixed right-5 top-5 z-[70] max-w-sm rounded-lg px-4 py-3 text-sm font-medium text-white shadow-lg ${
            toast.type === 'error'
              ? 'bg-red-600'
              : 'bg-emerald-600'
          }`}
        >
          {toast.message}
        </div>
      )}
    </>
  );
}