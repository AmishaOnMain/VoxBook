import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { HardDrive, KeyRound, LogOut, Save, Trash2, User } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { PLAYBACK_SPEEDS, usePlayer } from "../context/PlayerContext";
import { useToast } from "../context/ToastContext";
import { audioService } from "../services/audio";
import { authService } from "../services/auth";
import { progressService } from "../services/progress";
import { formatBytes } from "../utils/format";
import Button from "../components/common/Button";
import { ErrorMessage, LoadingState } from "../components/common/LoadingState";
import Modal from "../components/common/Modal";

export default function Settings() {
  const { user, setUser, logout } = useAuth();
  const { resetPlayer } = usePlayer();
  const toast = useToast();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Narration preferences
  const [defaultMode, setDefaultMode] = useState("faithful");
  const [defaultVoice, setDefaultVoice] = useState("en-US-AriaNeural");
  const [defaultSpeed, setDefaultSpeed] = useState(1);
  const [preferredLanguage, setPreferredLanguage] = useState("en-US");
  const [voices, setVoices] = useState([]);
  const [savingPrefs, setSavingPrefs] = useState(false);

  // Storage
  const [storage, setStorage] = useState(null);

  // Profile & password
  const [fullName, setFullName] = useState(user?.full_name || "");
  const [savingProfile, setSavingProfile] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);

  // Destructive modals
  const [clearLibraryOpen, setClearLibraryOpen] = useState(false);
  const [clearingLibrary, setClearingLibrary] = useState(false);
  const [deleteAccountOpen, setDeleteAccountOpen] = useState(false);
  const [deleteAccountPassword, setDeleteAccountPassword] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);

  const loadData = useCallback(async () => {
    setError("");
    try {
      const [prefs, storageInfo, voiceList] = await Promise.all([
        progressService.getSettings(),
        progressService.getStorageInfo(),
        audioService.listVoices().catch(() => []),
      ]);
      setDefaultMode(prefs.default_narration_mode);
      setDefaultVoice(prefs.default_voice);
      setDefaultSpeed(prefs.default_playback_speed);
      setPreferredLanguage(prefs.preferred_language || "en-US");
      setStorage(storageInfo);
      setVoices(voiceList || []);
    } catch (err) {
      setError(err.message || "Unable to load settings.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    setFullName(user?.full_name || "");
  }, [user]);

  const locales = useMemo(() => {
    const set = new Set(voices.map((v) => v.locale).filter(Boolean));
    return Array.from(set).sort();
  }, [voices]);

  const filteredVoices = useMemo(() => {
    if (!voices.length) return [];
    const matches = voices.filter((v) => v.locale === preferredLanguage);
    return matches.length ? matches : voices;
  }, [voices, preferredLanguage]);

  const handleSavePrefs = async (e) => {
    e.preventDefault();
    setSavingPrefs(true);
    try {
      await progressService.updateSettings({
        default_narration_mode: defaultMode,
        default_voice: defaultVoice,
        default_playback_speed: defaultSpeed,
        preferred_language: preferredLanguage,
      });
      toast.success("Audio and narration defaults saved.");
    } catch (err) {
      toast.error(err.message || "Could not save preferences.");
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (fullName.trim().length < 2) {
      toast.error("Name must be at least 2 characters.");
      return;
    }
    setSavingProfile(true);
    try {
      const updated = await authService.updateProfile({ full_name: fullName.trim() });
      setUser(updated);
      toast.success("Profile updated.");
    } catch (err) {
      toast.error(err.message || "Could not update profile.");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast.error("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("New password and confirmation do not match.");
      return;
    }
    setChangingPassword(true);
    try {
      await authService.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
        confirm_password: confirmPassword,
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast.success("Password updated successfully.");
    } catch (err) {
      toast.error(err.message || "Failed to update password.");
    } finally {
      setChangingPassword(false);
    }
  };

  const handleClearLibrary = async () => {
    setClearingLibrary(true);
    try {
      const res = await progressService.deleteAllLibrary();
      resetPlayer();
      setClearLibraryOpen(false);
      await loadData();
      window.dispatchEvent(new CustomEvent("voxbook:library-updated"));
      toast.success(res.message || "Library data cleared.");
    } catch (err) {
      toast.error(err.message || "Failed to clear library data.");
    } finally {
      setClearingLibrary(false);
    }
  };

  const handleDeleteAccount = async (e) => {
    e.preventDefault();
    if (!deleteAccountPassword) {
      toast.error("Please enter your password to confirm deletion.");
      return;
    }
    setDeletingAccount(true);
    try {
      await authService.deleteAccount(deleteAccountPassword);
      resetPlayer();
      setUser(null);
      toast.success("Your account and library data have been deleted.");
      navigate("/login", { replace: true });
    } catch (err) {
      toast.error(err.message || "Could not delete account.");
      setDeletingAccount(false);
    }
  };

  if (loading) {
    return <LoadingState message="Loading settings..." />;
  }

  return (
    <div className="max-w-3xl space-y-8 pb-12">
      <div className="pb-4 border-b border-border">
        <h2 className="font-serif text-2xl text-text-primary">Settings & Account</h2>
        <p className="text-sm text-text-secondary mt-1">
          Configure your default narration preferences, inspect storage usage, and manage your account.
        </p>
      </div>

      <ErrorMessage message={error} onRetry={loadData} />

      {/* Audio & Narration Preferences */}
      <form
        onSubmit={handleSavePrefs}
        className="border border-border rounded-md bg-bg-secondary p-6 space-y-5"
      >
        <h3 className="font-serif text-lg text-text-primary">Audio Generation Defaults</h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="pref-mode" className="block text-xs text-text-secondary mb-1.5">
              Default narration mode
            </label>
            <select
              id="pref-mode"
              value={defaultMode}
              onChange={(e) => setDefaultMode(e.target.value)}
              className="w-full bg-surface border border-border rounded px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent"
            >
              <option value="faithful">Faithful</option>
              <option value="study">Study</option>
            </select>
          </div>

          <div>
            <label htmlFor="pref-speed" className="block text-xs text-text-secondary mb-1.5">
              Default playback speed
            </label>
            <select
              id="pref-speed"
              value={defaultSpeed}
              onChange={(e) => setDefaultSpeed(Number(e.target.value))}
              className="w-full bg-surface border border-border rounded px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent"
            >
              {PLAYBACK_SPEEDS.map((sp) => (
                <option key={sp} value={sp}>
                  {sp}x
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="pref-lang" className="block text-xs text-text-secondary mb-1.5">
              Preferred language / locale
            </label>
            <select
              id="pref-lang"
              value={preferredLanguage}
              onChange={(e) => {
                const loc = e.target.value;
                setPreferredLanguage(loc);
                const first = voices.find((v) => v.locale === loc);
                if (first) setDefaultVoice(first.short_name);
              }}
              className="w-full bg-surface border border-border rounded px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent"
            >
              {locales.length === 0 ? (
                <option value={preferredLanguage}>{preferredLanguage}</option>
              ) : (
                locales.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label htmlFor="pref-voice" className="block text-xs text-text-secondary mb-1.5">
              Default narrator voice
            </label>
            <select
              id="pref-voice"
              value={defaultVoice}
              onChange={(e) => setDefaultVoice(e.target.value)}
              className="w-full bg-surface border border-border rounded px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent"
            >
              {filteredVoices.length === 0 ? (
                <option value={defaultVoice}>{defaultVoice}</option>
              ) : (
                filteredVoices.map((v) => (
                  <option key={v.short_name} value={v.short_name}>
                    {v.short_name} ({v.gender})
                  </option>
                ))
              )}
            </select>
          </div>
        </div>

        <div className="flex justify-end">
          <Button type="submit" disabled={savingPrefs}>
            <Save className="w-4 h-4" />
            {savingPrefs ? "Saving..." : "Save Preferences"}
          </Button>
        </div>
      </form>

      {/* Storage Overview */}
      {storage && (
        <section className="border border-border rounded-md bg-bg-secondary p-6 space-y-4">
          <div className="flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-accent" />
            <h3 className="font-serif text-lg text-text-primary">Personal Storage</h3>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
            <div className="p-3 rounded bg-surface/60 border border-border/70">
              <p className="text-xs text-text-secondary">Total used</p>
              <p className="font-medium text-text-primary mt-1">{formatBytes(storage.total_bytes)}</p>
            </div>
            <div className="p-3 rounded bg-surface/60 border border-border/70">
              <p className="text-xs text-text-secondary">PDF uploads</p>
              <p className="font-medium text-text-primary mt-1">{formatBytes(storage.uploads_bytes)}</p>
            </div>
            <div className="p-3 rounded bg-surface/60 border border-border/70">
              <p className="text-xs text-text-secondary">Audio files</p>
              <p className="font-medium text-text-primary mt-1">{formatBytes(storage.audio_bytes)}</p>
            </div>
            <div className="p-3 rounded bg-surface/60 border border-border/70">
              <p className="text-xs text-text-secondary">Max upload</p>
              <p className="font-medium text-text-primary mt-1">{storage.max_upload_size_mb} MB</p>
            </div>
          </div>
        </section>
      )}

      {/* Account Profile */}
      <form
        onSubmit={handleSaveProfile}
        className="border border-border rounded-md bg-bg-secondary p-6 space-y-4"
      >
        <div className="flex items-center gap-2">
          <User className="w-4 h-4 text-accent" />
          <h3 className="font-serif text-lg text-text-primary">Account Profile</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="acc-name" className="block text-xs text-text-secondary mb-1.5">
              Full name
            </label>
            <input
              id="acc-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full bg-surface border border-border rounded px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent"
              required
            />
          </div>
          <div>
            <label htmlFor="acc-email" className="block text-xs text-text-secondary mb-1.5">
              Email address
            </label>
            <input
              id="acc-email"
              type="email"
              value={user?.email || ""}
              disabled
              className="w-full bg-surface/50 border border-border rounded px-3 py-2 text-sm text-text-secondary cursor-not-allowed"
            />
          </div>
        </div>

        <div className="flex items-center justify-between pt-1">
          <Button
            variant="secondary"
            onClick={async () => {
              await logout();
              navigate("/login", { replace: true });
            }}
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </Button>

          <Button type="submit" disabled={savingProfile}>
            <Save className="w-4 h-4" />
            {savingProfile ? "Saving..." : "Update Name"}
          </Button>
        </div>
      </form>

      {/* Change Password */}
      <form
        onSubmit={handleChangePassword}
        className="border border-border rounded-md bg-bg-secondary p-6 space-y-4"
      >
        <div className="flex items-center gap-2">
          <KeyRound className="w-4 h-4 text-accent" />
          <h3 className="font-serif text-lg text-text-primary">Change Password</h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="cur-pw" className="block text-xs text-text-secondary mb-1.5">
              Current password
            </label>
            <input
              id="cur-pw"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
              className="w-full bg-surface border border-border rounded px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent"
            />
          </div>
          <div>
            <label htmlFor="new-pw" className="block text-xs text-text-secondary mb-1.5">
              New password
            </label>
            <input
              id="new-pw"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              className="w-full bg-surface border border-border rounded px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent"
            />
          </div>
          <div>
            <label htmlFor="cnf-pw" className="block text-xs text-text-secondary mb-1.5">
              Confirm new password
            </label>
            <input
              id="cnf-pw"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              className="w-full bg-surface border border-border rounded px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <Button type="submit" variant="secondary" disabled={changingPassword}>
            {changingPassword ? "Updating..." : "Update Password"}
          </Button>
        </div>
      </form>

      {/* Danger Zone */}
      <section className="border border-error/40 rounded-md bg-error/5 p-6 space-y-4">
        <h3 className="font-serif text-lg text-text-primary">Data & Account Removal</h3>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border/70">
          <div>
            <p className="text-sm font-medium text-text-primary">Delete all library data</p>
            <p className="text-xs text-text-secondary mt-0.5">
              Remove all uploaded PDFs, generated audiobooks, and listening progress while keeping your account.
            </p>
          </div>
          <Button variant="danger" onClick={() => setClearLibraryOpen(true)}>
            <Trash2 className="w-4 h-4" />
            Delete Library
          </Button>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-text-primary">Delete account permanently</p>
            <p className="text-xs text-text-secondary mt-0.5">
              Permanently delete your user profile, uploaded documents, audio files, and listening history.
            </p>
          </div>
          <Button variant="danger" onClick={() => setDeleteAccountOpen(true)}>
            <Trash2 className="w-4 h-4" />
            Delete Account
          </Button>
        </div>
      </section>

      {/* Clear Library Modal */}
      <Modal
        open={clearLibraryOpen}
        onClose={() => setClearLibraryOpen(false)}
        title="Delete All Library Data"
      >
        <div className="space-y-4">
          <p className="text-sm text-text-secondary leading-relaxed">
            This will permanently delete all books, chapters, uploaded PDFs, generated audio files,
            and listening history associated with your account. This action cannot be undone.
          </p>
          <div className="flex justify-end gap-3">
            <Button
              variant="secondary"
              onClick={() => setClearLibraryOpen(false)}
              disabled={clearingLibrary}
            >
              Cancel
            </Button>
            <Button variant="danger" onClick={handleClearLibrary} disabled={clearingLibrary}>
              {clearingLibrary ? "Deleting..." : "Confirm Delete All"}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Delete Account Modal */}
      <Modal
        open={deleteAccountOpen}
        onClose={() => {
          setDeleteAccountOpen(false);
          setDeleteAccountPassword("");
        }}
        title="Delete Account Permanently"
      >
        <form onSubmit={handleDeleteAccount} className="space-y-4">
          <p className="text-sm text-text-secondary leading-relaxed">
            Enter your password to permanently delete your account and all stored audiobooks,
            documents, and listening records.
          </p>
          <div>
            <label htmlFor="del-acc-pw" className="block text-xs text-text-secondary mb-1.5">
              Password confirmation
            </label>
            <input
              id="del-acc-pw"
              type="password"
              value={deleteAccountPassword}
              onChange={(e) => setDeleteAccountPassword(e.target.value)}
              required
              placeholder="Enter your password"
              className="w-full bg-surface border border-border rounded px-3 py-2 text-sm text-text-primary focus:outline-none focus:border-accent"
            />
          </div>
          <div className="flex justify-end gap-3">
            <Button
              variant="secondary"
              onClick={() => {
                setDeleteAccountOpen(false);
                setDeleteAccountPassword("");
              }}
              disabled={deletingAccount}
            >
              Cancel
            </Button>
            <Button type="submit" variant="danger" disabled={deletingAccount}>
              {deletingAccount ? "Deleting..." : "Delete Account"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
