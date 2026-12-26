import { api } from '../api.js';
import { el, field, input, textarea, readForm, toast, modal, date } from '../ui.js';

export const downloadLetter = (applicationId, letter) =>
  api.download(`/applications/${applicationId}/offer-letter/pdf`, `offer-letter-${letter.ref_no}.pdf`)
    .catch(e => toast(e.message, 'error'));

/** The company's form for one candidate's letter. onSaved runs after every save. */
export async function offerLetterModal(a, onSaved) {
  let data;
  try { data = await api.get(`/applications/${a.id}/offer-letter`); } catch (e) { return toast(e.message, 'error'); }
  let { letter } = data;
  const { defaults, drive } = data;
  const path = `/applications/${a.id}/offer-letter`;

  if (letter?.sent_at && a.status === 'hired') {
    return modal({
      title: `Offer letter for ${a.name}`,
      body: el('p', { text: `Letter ${letter.ref_no} was sent on ${date(letter.sent_at)}. The candidate is hired, so it can no longer be changed.` }),
      actions: [{ label: 'Close' }, { label: 'Download PDF', variant: 'primary', keepOpen: true, onClick: () => downloadLetter(a.id, letter) }]
    });
  }

  const from = letter || defaults;
  const v = (k) => from[k] ?? '';
  const sent = !!letter?.sent_at;
  const internship = drive.role_type === 'internship';
  const range = drive.ctc_max ? `The drive advertised ₹${drive.ctc_min || 0} to ${drive.ctc_max} LPA.` : '';
  const form = el('div', {},
    el('p.small.muted', { text: sent
      ? 'The candidate already has this letter. Changes go out as a revised letter.'
      : 'The candidate sees nothing until you select Send letter.' }),
    el('div.form-grid', {},
      el('div.full', {}, field('Position', input('designation', { value: v('designation'), maxlength: '150' }))),
      internship ? null : field('Package (LPA)', input('package_lpa', { type: 'number', step: '0.01', min: '0', value: v('package_lpa') }), range),
      drive.role_type === 'fulltime' ? null : field('Monthly stipend (₹)', input('stipend_month', { type: 'number', min: '0', value: v('stipend_month') })),
      field('Location', input('location', { value: v('location'), maxlength: '200' })),
      field('Joining date', input('joining_date', { type: 'date', value: v('joining_date') })),
      field('Reply by (optional)', input('respond_by', { type: 'date', value: v('respond_by') }), 'The candidate is reminded the day before.'),
      field('Issued by', input('signatory_name', { value: v('signatory_name'), maxlength: '100' })),
      field('Their title', input('signatory_title', { value: v('signatory_title'), placeholder: 'HR Manager', maxlength: '100' })),
      el('div.full', {}, field('Terms and conditions (optional)', textarea('terms', { value: v('terms'), maxlength: '3000', placeholder: 'Probation, documents to bring, notice period…' })))
    )
  );

  const put = async (send) => {
    try {
      const r = await api.put(path, { ...readForm(form), send });
      letter = r.letter;
      toast(r.message);
      onSaved?.();
      return true;
    } catch (e) { toast(e.message, 'error'); return false; }
  };

  modal({
    title: `Offer letter for ${a.name}`,
    body: form,
    actions: [
      { label: 'Close' },
      sent
        ? { label: 'Download sent letter', keepOpen: true, onClick: () => downloadLetter(a.id, letter) }
        : { label: 'Save draft and preview', keepOpen: true, onClick: async () => { if (await put(false)) await downloadLetter(a.id, letter); } },
      { label: sent ? 'Send revised letter' : 'Send letter', variant: 'primary', onClick: () => put(true) }
    ]
  });
}
