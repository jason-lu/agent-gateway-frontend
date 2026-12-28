import { useState } from 'react'
import { useSandbox } from './useSandbox'

/** Turns the caller's own shell sandbox on and off. */
export function SandboxSection() {
  const { status, problem, busy, turnOn, turnOff, deleteFiles } = useSandbox()
  const [confirming, setConfirming] = useState(false)

  return (
    <div className="settings-pane">
      <p className="dialog-sub">
        {'开启后，助手可以在你专属的 Linux 沙箱里运行命令和代码（bash、Python、Node.js、git），执行前会先征求你的同意。' +
          '文件和你安装的软件保存在沙箱的主目录，上限 2 GB，其他用户看不到。'}
      </p>

      {problem ? (
        <div className="error-banner" role="alert">
          {problem}
        </div>
      ) : null}

      {status === null ? (
        problem ? null : <div className="mcp-empty">加载中…</div>
      ) : (
        <div className="mcp-list">
          <div className="mcp-row">
            <div className="mcp-row-main">
              <div className="mcp-row-name">Shell 沙箱</div>
              <div className="mcp-row-detail" role="status">
                {status.state === 'pending'
                  ? '正在处理，通常只需几秒…'
                  : status.state === 'on'
                    ? '已开启，从你的下一条消息起可用'
                    : status.full
                      ? '名额已满，暂时无法开启'
                      : status.files
                        ? '已关闭，文件仍保留'
                        : '未开启'}
              </div>
            </div>
            <div className="mcp-row-actions">
              {status.state === 'on' ? (
                <button className="btn" disabled={busy} onClick={() => void turnOff()}>
                  关闭
                </button>
              ) : (
                <button className="btn btn-primary" disabled={busy || status.full} onClick={() => void turnOn()}>
                  {status.state === 'pending' ? <span className="spinner" aria-label="处理中" /> : '开启'}
                </button>
              )}
            </div>
          </div>

          {status.files || status.state === 'on' ? (
            <div className="mcp-row">
              <div className="mcp-row-main">
                <div className="mcp-row-name">沙箱文件</div>
                <div className="mcp-row-detail">
                  {confirming ? '将关闭沙箱并删除其中所有文件和软件，无法恢复。' : '关闭沙箱不会删除文件，重新开启后仍在。'}
                </div>
              </div>
              <div className="mcp-row-actions">
                {confirming ? (
                  <>
                    <button
                      className="btn btn-danger"
                      disabled={busy}
                      onClick={() => {
                        setConfirming(false)
                        void deleteFiles()
                      }}
                    >
                      确认删除
                    </button>
                    <button className="btn btn-ghost" onClick={() => setConfirming(false)}>
                      取消
                    </button>
                  </>
                ) : (
                  <button className="btn btn-ghost" disabled={busy} onClick={() => setConfirming(true)}>
                    删除文件
                  </button>
                )}
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  )
}
