import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api";
import Sidebar from "../components/Sidebar";
import RecordForm from "../components/RecordForm";
import RecordList from "../components/RecordList";

export default function DashboardPage({ user, onSignOut }) {
  const [modules, setModules] = useState([]);
  const [active, setActive] = useState("roadBlockages");
  const [records, setRecords] = useState([]);
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");
  const activeRef = useRef(active);
  const requestIdRef = useRef(0);
  const abortControllerRef = useRef(null);

  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  useEffect(() => {
    api.modules().then((result) => setModules(result)).catch((err) => setMessage(err.message));
  }, []);

  const loadRecords = useCallback(async (targetModule = activeRef.current) => {
    if (!targetModule) return;

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    const requestId = ++requestIdRef.current;
    const isStale = () =>
      controller.signal.aborted ||
      requestId !== requestIdRef.current ||
      activeRef.current !== targetModule;

    setBusy(true);
    setMessage("");
    try {
      const result = await api.list(targetModule, { signal: controller.signal });
      if (isStale()) return;
      setRecords(result.items || []);
    } catch (error) {
      if (error.name === "AbortError" || isStale()) return;
      setRecords([]);
      setMessage(error.message);
    } finally {
      if (!isStale()) {
        setBusy(false);
      }
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
    }
  }, []);

  useEffect(() => {
    if (!active) return;
    activeRef.current = active;
    setForm({});
    setRecords([]);
    loadRecords(active);

    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
    };
  }, [active, loadRecords]);

  async function saveRecord(event) {
    event.preventDefault();
    const targetModule = active;
    setMessage("");
    try {
      await api.create(targetModule, form);
      if (activeRef.current !== targetModule) return;
      setForm({});
      setMessage("Record saved successfully.");
      await loadRecords(targetModule);
    } catch (error) {
      if (activeRef.current !== targetModule) return;
      setMessage(error.message);
    }
  }

  async function removeRecord(id) {
    if (!window.confirm("Are you sure you want to delete this record?")) return;
    const targetModule = active;
    try {
      await api.remove(targetModule, id);
      if (activeRef.current !== targetModule) return;
      setMessage("Record deleted.");
      await loadRecords(targetModule);
    } catch (error) {
      if (activeRef.current !== targetModule) return;
      setMessage(error.message);
    }
  }

  const current = modules.find((item) => item.key === active);
  const filteredRecords = useMemo(
    () =>
      records.filter((record) =>
        JSON.stringify(record.data).toLowerCase().includes(search.toLowerCase())
      ),
    [records, search]
  );

  return (
    <div className="layout">
      <Sidebar
        modules={modules}
        active={active}
        onSelect={setActive}
        user={user}
        onSignOut={onSignOut}
      />

      <main className="content">
        <header className="page-header">
          <div>
            <p className="eyebrow">OPERATIONS / MODULES</p>
            <h1>{current?.label || "Emergency operations"}</h1>
            <p className="muted">Manage and review operational records in one place.</p>
          </div>
          <span className="role-pill">{user.role}</span>
        </header>

        {message && <div className="notice">{message}</div>}

        <RecordForm
          active={active}
          current={current}
          form={form}
          setForm={setForm}
          busy={busy}
          onSubmit={saveRecord}
        />

        <RecordList
          records={filteredRecords}
          search={search}
          onSearchChange={setSearch}
          onRefresh={() => loadRecords(active)}
          busy={busy}
          userRole={user.role}
          onDelete={removeRecord}
        />

        <footer>
          Use verified information when recording an emergency. This dashboard is not a substitute for contacting local emergency services.
        </footer>
      </main>
    </div>
  );
}
