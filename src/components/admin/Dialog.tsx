'use client';

// 관리자용 큰 확인창 (브라우저 기본 confirm/prompt 대신)
// - 글씨·버튼을 크게, 버튼에 "무엇을 하는지" 그대로 적는다 (예: [주문 취소하기] / [그만두기])
// - 휴대폰 [뒤로가기]를 누르면 [그만두기]와 같이 창만 닫힌다 (화면은 그대로)
// 사용법: const ok = await ask({ title: '삭제할까요?', confirmText: '삭제하기', danger: true });
//        ok 가 null 이면 취소, 아니면 입력값 객체
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { onBack, popSilently, pushEntry } from '@/components/admin/backButton';

export interface AskField {
    name: string;
    label: string;
    placeholder?: string;
    /** 있으면 버튼으로 고르기 (마지막에 '직접 입력' 칸이 함께 나옴) */
    choices?: string[];
    defaultValue?: string;
    hint?: string;
}

export interface AskOptions {
    title: string;
    message?: React.ReactNode;
    confirmText?: string;
    cancelText?: string;
    danger?: boolean;
    fields?: AskField[];
}

type Values = Record<string, string>;

interface DialogState {
    opts: AskOptions | null;
    resolve: ((v: Values | null) => void) | null;
    open: (opts: AskOptions, resolve: (v: Values | null) => void) => void;
    close: (v: Values | null, byBackButton?: boolean) => void;
}

// 창을 열 때 쌓은 '뒤로가기용 기록'이 아직 남아 있는지
let entryPushed = false;
let offBack: (() => void) | null = null;

const useDialog = create<DialogState>((set, get) => ({
    opts: null,
    resolve: null,
    open: (opts, resolve) => {
        get().resolve?.(null); // 이전 창이 열려 있으면 취소 처리
        set({ opts, resolve });
        if (!entryPushed) {
            pushEntry();
            entryPushed = true;
            offBack = onBack(() => {
                if (!get().opts) return false;
                get().close(null, true);
                return true;
            });
        }
    },
    close: async (v, byBackButton = false) => {
        const resolve = get().resolve;
        set({ opts: null, resolve: null });
        offBack?.();
        offBack = null;
        if (entryPushed) {
            entryPushed = false;
            // 버튼으로 닫았으면 쌓아둔 기록을 치운 뒤에 결과를 알려준다 (다음 동작과 꼬이지 않게)
            if (!byBackButton) await popSilently();
        }
        resolve?.(v);
    },
}));

/** 확인창을 띄우고, [확인]이면 입력값 객체 / [취소]면 null */
export function ask(opts: AskOptions): Promise<Values | null> {
    return new Promise(resolve => useDialog.getState().open(opts, resolve));
}

/** AdminShell 에 한 번만 놓는다 */
export function AdminDialogHost() {
    const { opts, close } = useDialog();
    if (!opts) return null;
    return <DialogBody key={opts.title + String(opts.message)} opts={opts} close={close} />;
}

function DialogBody({ opts, close }: { opts: AskOptions; close: (v: Values | null) => void }) {
    const [values, setValues] = useState<Values>(() =>
        Object.fromEntries((opts.fields || []).map(f => [f.name, f.defaultValue || ''])));

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(null); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [close]);

    const set = (k: string, v: string) => setValues(x => ({ ...x, [k]: v }));

    return (
        <div className="fixed inset-0 z-[200] bg-black/50 flex items-end md:items-center justify-center p-0 md:p-6" onClick={() => close(null)}>
            <div
                role="dialog"
                aria-modal="true"
                className="bg-white text-gray-900 w-full md:max-w-lg rounded-t-3xl md:rounded-3xl shadow-2xl max-h-[90vh] overflow-y-auto"
                style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
                onClick={e => e.stopPropagation()}
            >
                <div className="p-6 space-y-4">
                    <h2 className="text-2xl font-extrabold leading-snug">{opts.title}</h2>
                    {opts.message && <div className="text-lg text-gray-700 whitespace-pre-line leading-relaxed">{opts.message}</div>}

                    {(opts.fields || []).map(f => (
                        <div key={f.name} className="space-y-2">
                            <p className="text-base font-bold text-gray-700">{f.label}</p>
                            {f.choices && (
                                <div className="grid grid-cols-2 gap-2">
                                    {f.choices.map(c => (
                                        <button key={c} type="button" onClick={() => set(f.name, c)}
                                            className={`py-3 px-2 rounded-xl border-2 text-base font-bold ${values[f.name] === c ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-gray-200 bg-white text-gray-700'}`}>
                                            {c}
                                        </button>
                                    ))}
                                </div>
                            )}
                            <input
                                className="w-full px-4 py-3 rounded-xl border-2 border-gray-200 bg-white text-lg focus:border-blue-500 focus:outline-none placeholder:text-gray-400"
                                value={values[f.name] || ''}
                                placeholder={f.placeholder || (f.choices ? '또는 직접 입력' : '')}
                                onChange={e => set(f.name, e.target.value)}
                            />
                            {f.hint && <p className="text-sm text-gray-500">{f.hint}</p>}
                        </div>
                    ))}
                </div>

                <div className="grid grid-cols-2 gap-3 p-4 border-t border-gray-100">
                    <button type="button" onClick={() => close(null)}
                        className="py-4 rounded-2xl border-2 border-gray-300 bg-white text-lg font-bold text-gray-700">
                        {opts.cancelText || '그만두기'}
                    </button>
                    <button type="button" onClick={() => close(values)} autoFocus
                        className={`py-4 rounded-2xl text-lg font-bold text-white ${opts.danger ? 'bg-red-600' : 'bg-blue-600'}`}>
                        {opts.confirmText || '확인'}
                    </button>
                </div>
            </div>
        </div>
    );
}
