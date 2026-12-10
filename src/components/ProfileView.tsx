import React, { useRef, useState } from 'react';
import { Camera, Check, Lock, LogOut, Phone, Save, User } from 'lucide-react';
import { Avatar } from './Avatar';
import { compressImageFile } from '../utils/media';
import type { UserProfile } from '../types';

interface ProfileViewProps {
  me: UserProfile;
  onUpdateProfile: (patch: {
    name?: string;
    about?: string;
    avatarImage?: string;
    pin?: string;
  }) => Promise<void>;
  onLogout: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  me,
  onUpdateProfile,
  onLogout,
}) => {
  const [name, setName] = useState(me.name);
  const [about, setAbout] = useState(me.about);
  const [avatarImage, setAvatarImage] = useState(me.avatarImage || '');
  const [pin, setPin] = useState('');
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);

  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const dataUrl = await compressImageFile(file, 480, 0.85);
    setAvatarImage(dataUrl);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onUpdateProfile({
        name: name.trim() || me.name,
        about: about.trim(),
        avatarImage,
        ...(pin.trim() ? { pin: pin.trim() } : {}),
      });
      setPin('');
      setSavedBanner(true);
      setTimeout(() => setSavedBanner(false), 2000);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto bg-slate-50 dark:bg-[#111b21] p-4 sm:p-6">
      <div className="max-w-xl mx-auto space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">My Profile</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Manage your display name, profile photo, about status, and security PIN
          </p>
        </div>

        <form
          onSubmit={handleSave}
          className="bg-white dark:bg-[#202c33] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5"
        >
          <div className="flex flex-col items-center">
            <div className="relative">
              <Avatar
                name={name || me.name}
                color={me.avatarColor}
                image={avatarImage || undefined}
                size="xl"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                aria-label="Upload profile photo"
                className="absolute bottom-0 right-0 w-9 h-9 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center shadow-lg cursor-pointer"
              >
                <Camera className="w-4 h-4" />
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                onChange={handleAvatarChange}
                className="hidden"
              />
            </div>
            <p className="mt-3 text-sm font-mono tabular-nums text-emerald-600 dark:text-emerald-400 font-medium">
              {me.phone} · {me.nearbyCode}
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
              Display Name
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={48}
                className="w-full h-11 pl-10 pr-4 rounded-xl bg-slate-100 dark:bg-[#2a3942] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
              About
            </label>
            <input
              type="text"
              value={about}
              onChange={(e) => setAbout(e.target.value)}
              maxLength={140}
              placeholder="Available on MT Near Chat"
              className="w-full h-11 px-4 rounded-xl bg-slate-100 dark:bg-[#2a3942] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
              Phone Number
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={me.phone}
                readOnly
                className="w-full h-11 pl-10 pr-4 rounded-xl bg-slate-100/70 dark:bg-[#182229] text-sm font-mono tabular-nums text-slate-500 dark:text-slate-400"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
              {me.hasPin ? 'Change Account PIN (leave blank to keep current)' : 'Set Security PIN (4–8 digits)'}
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                maxLength={8}
                placeholder="Optional 4–8 digit PIN"
                className="w-full h-11 pl-10 pr-4 rounded-xl bg-slate-100 dark:bg-[#2a3942] text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={onLogout}
              className="h-11 px-4 rounded-xl border border-rose-500/30 text-rose-500 hover:bg-rose-500/10 text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>

            <button
              type="submit"
              disabled={saving}
              className="h-11 px-6 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              {savedBanner ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
              {savedBanner ? 'Saved' : saving ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
