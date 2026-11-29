import React, { useEffect, useState } from 'react';
import {
  Check,
  CloudUpload,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  FolderUp,
  LogOut,
  RefreshCw,
  Share2,
  X,
} from 'lucide-react';
import { User } from 'firebase/auth';
import JSZip from 'jszip';
import {
  getAccessToken,
  googleSignIn,
  initAuth,
  logout,
} from '../utils/googleDrive';

interface ProjectFileEntry {
  path: string;
  mimeType: string;
  size: number;
  content: string;
  encoding: 'utf8' | 'base64';
}

interface ShareProjectModalProps {
  showTitle: string;
  onClose: () => void;
}

export const ShareProjectModal: React.FC<ShareProjectModalProps> = ({
  showTitle,
  onClose,
}) => {
  const [files, setFiles] = useState<ProjectFileEntry[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(true);
  const [selectedFile, setSelectedFile] = useState<ProjectFileEntry | null>(null);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  // Google Drive Auth State
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Drive Upload State
  const [isUploadingZip, setIsUploadingZip] = useState(false);
  const [isUploadingFolder, setIsUploadingFolder] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string | null>(null);
  const [driveResult, setDriveResult] = useState<{
    name: string;
    webViewLink: string;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = initAuth(
      (authedUser, accessToken) => {
        setUser(authedUser);
        setToken(accessToken);
        setNeedsAuth(false);
      },
      () => {
        setUser(null);
        setToken(null);
        setNeedsAuth(true);
      }
    );
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    let active = true;
    setLoadingFiles(true);
    fetch('/api/project-files')
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        const list = Array.isArray(data?.files) ? (data.files as ProjectFileEntry[]) : [];
        setFiles(list);
        if (list.length > 0) setSelectedFile(list[0]);
      })
      .catch(() => {
        if (active) setErrorMsg('تعذر تحميل قائمة ملفات اللعبة.');
      })
      .finally(() => {
        if (active) setLoadingFiles(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleGoogleLogin = async () => {
    setIsLoggingIn(true);
    setErrorMsg(null);
    try {
      const result = await googleSignIn();
      if (result) {
        setUser(result.user);
        setToken(result.accessToken);
        setNeedsAuth(false);
      }
    } catch {
      setErrorMsg('تعذر تسجيل الدخول بحساب Google. تأكد من السماح بالنافذة المنبثقة.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    setUser(null);
    setToken(null);
    setNeedsAuth(true);
    setDriveResult(null);
  };

  const handleCopyCode = async (file: ProjectFileEntry) => {
    try {
      await navigator.clipboard.writeText(file.content);
      setCopiedPath(file.path);
      window.setTimeout(() => setCopiedPath(null), 2000);
    } catch {
      setErrorMsg('تعذر نسخ الكود إلى الحافظة.');
    }
  };

  const handleDownloadLocalZip = async () => {
    setErrorMsg(null);
    try {
      const zip = new JSZip();
      for (const f of files) {
        if (f.encoding === 'base64') {
          zip.file(f.path, f.content, { base64: true });
        } else {
          zip.file(f.path, f.content);
        }
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'huroof-maa-fares-source.zip';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      setErrorMsg('تعذر تجهيز ملف ZIP للتنزيل.');
    }
  };

  const uploadMultipartToDrive = async (
    accessToken: string,
    metadata: { name: string; mimeType: string; parents?: string[] },
    contentBlob: Blob
  ): Promise<{ id: string; name: string; webViewLink?: string }> => {
    const form = new FormData();
    form.append(
      'metadata',
      new Blob([JSON.stringify(metadata)], { type: 'application/json' })
    );
    form.append('file', contentBlob);

    const res = await fetch(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
        body: form,
      }
    );

    if (res.status === 401 || res.status === 403) {
      setNeedsAuth(true);
      throw new Error('انتهت صلاحية الجلسة، يرجى تسجيل الدخول بحساب Google مرة أخرى.');
    }

    if (!res.ok) {
      throw new Error('فشل رفع الملف إلى Google Drive.');
    }

    return res.json();
  };

  const createDriveFolder = async (
    accessToken: string,
    folderName: string,
    parentId?: string
  ): Promise<{ id: string; webViewLink?: string }> => {
    const body: { name: string; mimeType: string; parents?: string[] } = {
      name: folderName,
      mimeType: 'application/vnd.google-apps.folder',
    };
    if (parentId) body.parents = [parentId];

    const res = await fetch(
      'https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      }
    );

    if (res.status === 401 || res.status === 403) {
      setNeedsAuth(true);
      throw new Error('انتهت صلاحية الجلسة، يرجى تسجيل الدخول بحساب Google مرة أخرى.');
    }
    if (!res.ok) {
      throw new Error('تعذر إنشاء المجلد في Google Drive.');
    }
    return res.json();
  };

  // Option A: Upload single ready-to-share ZIP archive to Google Drive
  const handleSaveZipToDrive = async () => {
    const activeToken = token || (await getAccessToken());
    if (!activeToken) {
      setNeedsAuth(true);
      return;
    }

    setIsUploadingZip(true);
    setErrorMsg(null);
    setDriveResult(null);
    setUploadProgress('جارٍ ضغط ملفات اللعبة...');

    try {
      const zip = new JSZip();
      for (const f of files) {
        if (f.encoding === 'base64') {
          zip.file(f.path, f.content, { base64: true });
        } else {
          zip.file(f.path, f.content);
        }
      }
      const zipBlob = await zip.generateAsync({ type: 'blob' });

      setUploadProgress('جارٍ رفع حزمة ZIP إلى Google Drive...');
      const uploaded = await uploadMultipartToDrive(
        activeToken,
        {
          name: `حروف مع فارس - ملفات اللعبة الكاملة.zip`,
          mimeType: 'application/zip',
        },
        zipBlob
      );

      setDriveResult({
        name: uploaded.name,
        webViewLink:
          uploaded.webViewLink ||
          `https://drive.google.com/file/d/${uploaded.id}/view`,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'تعذر رفع ملف ZIP إلى Google Drive.';
      setErrorMsg(msg);
    } finally {
      setIsUploadingZip(false);
      setUploadProgress(null);
    }
  };

  // Option B: Upload full folder structure with individual code files to Google Drive
  const handleSaveFolderToDrive = async () => {
    const activeToken = token || (await getAccessToken());
    if (!activeToken) {
      setNeedsAuth(true);
      return;
    }

    setIsUploadingFolder(true);
    setErrorMsg(null);
    setDriveResult(null);
    setUploadProgress('جارٍ إنشاء مجلد المشروع في Google Drive...');

    try {
      const rootFolderName = `${showTitle} - الكود المصدري`;
      const rootFolder = await createDriveFolder(activeToken, rootFolderName);
      const folderCache = new Map<string, string>();
      folderCache.set('', rootFolder.id);

      const ensureSubfolder = async (dirPath: string): Promise<string> => {
        if (folderCache.has(dirPath)) return folderCache.get(dirPath)!;
        const parts = dirPath.split('/');
        let currentPath = '';
        let parentId = rootFolder.id;

        for (const part of parts) {
          currentPath = currentPath ? `${currentPath}/${part}` : part;
          if (folderCache.has(currentPath)) {
            parentId = folderCache.get(currentPath)!;
          } else {
            const sub = await createDriveFolder(activeToken, part, parentId);
            folderCache.set(currentPath, sub.id);
            parentId = sub.id;
          }
        }
        return parentId;
      };

      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        setUploadProgress(`جارٍ رفع (${i + 1}/${files.length}): ${f.path}`);

        const slashIdx = f.path.lastIndexOf('/');
        const dirPath = slashIdx >= 0 ? f.path.slice(0, slashIdx) : '';
        const fileName = slashIdx >= 0 ? f.path.slice(slashIdx + 1) : f.path;
        const parentId = await ensureSubfolder(dirPath);

        const blob = new Blob([f.content], { type: f.mimeType || 'text/plain' });
        await uploadMultipartToDrive(
          activeToken,
          {
            name: fileName,
            mimeType: f.mimeType || 'text/plain',
            parents: [parentId],
          },
          blob
        );
      }

      setDriveResult({
        name: rootFolderName,
        webViewLink:
          rootFolder.webViewLink ||
          `https://drive.google.com/drive/folders/${rootFolder.id}`,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'تعذر رفع المجلد إلى Google Drive.';
      setErrorMsg(msg);
    } finally {
      setIsUploadingFolder(false);
      setUploadProgress(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#060B16]/85 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="تصدير ومشاركة ملفات اللعبة"
    >
      <div className="animate-modal-enter relative w-full max-w-[920px] my-auto rounded-2xl bg-[#111B33] border border-slate-700/80 shadow-[0_30px_90px_rgba(0,0,0,0.85)] overflow-hidden flex flex-col max-h-[90vh]">
        {/* Top Modal Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-400 flex items-center justify-center">
              <Share2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-black text-xl text-white">
                مشاركة وحفظ ملفات «{showTitle}»
              </h2>
              <p className="text-xs text-slate-400">
                احفظ ملفات اللعبة كاملة على Google Drive أو نزّلها كملف ZIP جاهز لـ GitHub
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-9 h-9 rounded-xl bg-[#0D162B] border border-slate-700 hover:border-slate-500 text-slate-300 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Action Strip: Direct ZIP Download & Google Drive Export */}
        <div className="p-5 bg-[#0D162B]/90 border-b border-slate-800 space-y-4 shrink-0">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
            {/* Box 1: Direct Local ZIP Download */}
            <div className="rounded-xl bg-[#111B33] border border-slate-700/80 p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="font-display font-bold text-sm text-white">
                  1. تنزيل مباشر على جهازك (ZIP)
                </div>
                <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                  يجمع كل ملفات اللعبة (<span className="tabular-nums text-white font-bold">{files.length}</span> ملفاً) في ملف مضغوط واحد جاهز لفك الضغط أو الرفع على GitHub.
                </p>
              </div>
              <button
                type="button"
                disabled={loadingFiles || files.length === 0}
                onClick={handleDownloadLocalZip}
                className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0B1221] font-display font-extrabold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                <span>تنزيل ملفات اللعبة (ZIP)</span>
              </button>
            </div>

            {/* Box 2: Google Drive Cloud Save & Share */}
            <div className="rounded-xl bg-[#111B33] border border-slate-700/80 p-4 flex flex-col justify-between gap-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-display font-bold text-sm text-white">
                    2. حفظ ومشاركة عبر Google Drive
                  </div>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                    {needsAuth
                      ? 'سجّل الدخول بحساب Google لرفع ملفات اللعبة مباشرة إلى حسابك في Drive ومشاركتها برابط.'
                      : `متصل بحساب: ${user?.email || user?.displayName || 'Google'}`}
                  </p>
                </div>
                {!needsAuth && (
                  <button
                    type="button"
                    onClick={handleLogout}
                    title="تسجيل الخروج"
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>خروج</span>
                  </button>
                )}
              </div>

              {needsAuth ? (
                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  disabled={isLoggingIn}
                  className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-900 font-display font-bold text-sm flex items-center justify-center gap-2.5 shadow-sm transition-colors cursor-pointer disabled:opacity-60"
                >
                  <svg
                    version="1.1"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    className="w-5 h-5 shrink-0 block"
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                    <path fill="none" d="M0 0h48v48H0z" />
                  </svg>
                  <span>{isLoggingIn ? 'جارٍ تسجيل الدخول...' : 'Sign in with Google'}</span>
                </button>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={isUploadingZip || isUploadingFolder || loadingFiles}
                    onClick={handleSaveZipToDrive}
                    className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-display font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <CloudUpload className="w-4 h-4" />
                    <span>رفع كملف ZIP إلى Drive</span>
                  </button>

                  <button
                    type="button"
                    disabled={isUploadingZip || isUploadingFolder || loadingFiles}
                    onClick={handleSaveFolderToDrive}
                    className="py-2.5 px-3 rounded-xl bg-[#1A2947] hover:bg-[#22355B] border border-slate-600 text-slate-100 font-display font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <FolderUp className="w-4 h-4 text-amber-400" />
                    <span>رفع كمجلد ملفات في Drive</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Progress or Drive Success Link Banner */}
          {uploadProgress && (
            <div className="px-4 py-2.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-200 text-xs font-bold flex items-center gap-2">
              <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
              <span>{uploadProgress}</span>
            </div>
          )}

          {driveResult && (
            <div className="px-4 py-3 rounded-xl bg-emerald-500/15 border border-emerald-400/50 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-emerald-200 font-bold">
                تم رفع «{driveResult.name}» بنجاح إلى حسابك في Google Drive!
              </div>
              <a
                href={driveResult.webViewLink}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#0B1221] font-display font-extrabold text-xs inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <span>فتح في Google Drive ومشاركته</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}

          {errorMsg && (
            <div className="px-4 py-2.5 rounded-xl bg-rose-500/15 border border-rose-400/40 text-rose-200 text-xs">
              {errorMsg}
            </div>
          )}
        </div>

        {/* File Browser & Instant Code Viewer */}
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 overflow-hidden">
          {/* Sidebar File List */}
          <div className="md:col-span-4 border-l border-slate-800 bg-[#0D162B]/60 overflow-y-auto p-3 space-y-1 max-h-[220px] md:max-h-none">
            <div className="text-xs font-bold text-slate-400 px-2 pb-2">
              ملفات الكود المصدري ({files.length})
            </div>
            {files.map((f) => {
              const active = selectedFile?.path === f.path;
              return (
                <button
                  key={f.path}
                  type="button"
                  onClick={() => setSelectedFile(f)}
                  className={`w-full px-3 py-2 rounded-lg text-left flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer ${
                    active
                      ? 'bg-amber-500/15 text-amber-300 border border-amber-400/40 font-bold'
                      : 'text-slate-300 hover:bg-slate-800/60'
                  }`}
                  dir="ltr"
                >
                  <span className="flex items-center gap-2 truncate">
                    <FileCode2 className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                    <span className="truncate">{f.path}</span>
                  </span>
                  <span className="text-[10px] text-slate-500 tabular-nums shrink-0">
                    {(f.size / 1024).toFixed(1)} KB
                  </span>
                </button>
              );
            })}
          </div>

          {/* Selected File Code View & Copy */}
          <div className="md:col-span-8 flex flex-col min-h-0 bg-[#090F1D]">
            {selectedFile ? (
              <>
                <div
                  className="flex items-center justify-between px-4 py-2.5 border-b border-slate-800 bg-[#0D162B]"
                  dir="ltr"
                >
                  <span className="text-xs font-mono text-slate-200 font-bold">
                    {selectedFile.path}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyCode(selectedFile)}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    dir="rtl"
                  >
                    {copiedPath === selectedFile.path ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span className="text-emerald-300">تم نسخ الكود</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>نسخ كود الملف</span>
                      </>
                    )}
                  </button>
                </div>
                <pre
                  dir="ltr"
                  className="flex-1 p-4 overflow-auto text-xs font-mono text-slate-300 leading-relaxed select-text"
                >
                  <code>{selectedFile.content}</code>
                </pre>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-sm text-slate-500 p-8">
                اختر ملفاً من القائمة لعرض الكود أو نسخه
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
