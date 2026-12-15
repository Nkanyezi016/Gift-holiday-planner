import { Copy, MessageCircle } from 'lucide-react';
import { useRef } from 'react';
import { Button } from './basics.tsx';
import { useToast } from './feedback.tsx';

/** A link to hand out. MPHO does not send messages itself, so copying or WhatsApp does the job. */
export function InviteLink({ path, message, label }: { path: string; message: string; label: string }) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const url = location.origin + path;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast('Link copied');
    } catch {
      // Clipboard access needs HTTPS or localhost. Selecting the text still lets people copy it.
      input.current?.select();
      toast('Press Ctrl+C, or hold the link, to copy it');
    }
  };
  return (
    <div className="stack" style={{ '--gap': '10px' } as object}>
      <input ref={input} className="input" readOnly value={url} aria-label={label} onFocus={(e) => e.target.select()} />
      <div className="row wrap">
        <Button small kind="primary" icon={<Copy size={16} />} onClick={copy}>Copy link</Button>
        <a className="btn sm" href={`https://wa.me/?text=${encodeURIComponent(`${message} ${url}`)}`} target="_blank" rel="noreferrer"><MessageCircle size={16} />WhatsApp</a>
      </div>
    </div>
  );
}
