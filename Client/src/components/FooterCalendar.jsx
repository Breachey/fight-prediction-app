import { useId, useState } from 'react';
import { CalendarDays, ChevronDown } from 'lucide-react';
import { API_URL } from '../config';

export default function FooterCalendar() {
  const urlId = useId();
  const [feedback, setFeedback] = useState('');
  const feedUrl = new URL(`${API_URL.replace(/\/$/, '')}/calendar/ufc.ics`, window.location.origin).href;
  const subscribeUrl = feedUrl.replace(/^https?:/, 'webcal:');

  const copyCalendarUrl = async () => {
    try {
      await navigator.clipboard.writeText(feedUrl);
      setFeedback('Subscription URL copied.');
    } catch {
      setFeedback('Select the subscription URL to copy it manually.');
    }
  };

  return (
    <details className="footer-calendar">
      <summary>
        <CalendarDays size={16} aria-hidden="true" />
        UFC calendar
        <ChevronDown className="footer-calendar__chevron" size={14} aria-hidden="true" />
      </summary>
      <div className="footer-calendar__panel">
        <p>Subscribe to upcoming UFC events and schedule updates.</p>
        <div className="footer-calendar__actions">
          <a href={subscribeUrl}>Open calendar app</a>
          <button type="button" onClick={copyCalendarUrl}>Copy subscription URL</button>
        </div>
        <label htmlFor={urlId}>Subscription URL</label>
        <input id={urlId} type="url" readOnly value={feedUrl} onFocus={event => event.target.select()} />
        <p>In Google Calendar, choose Other calendars → From URL. In Outlook, choose Add calendar → Subscribe from web.</p>
        <p className="footer-calendar__feedback" role="status">{feedback}</p>
      </div>
    </details>
  );
}
