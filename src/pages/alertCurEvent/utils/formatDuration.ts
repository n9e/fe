import moment from 'moment';

export function formatDuration(ms: number) {
  const d = moment.duration(ms);
  const totalDays = d.asDays();
  const totalHours = d.asHours();
  const totalMinutes = d.asMinutes();

  if (totalDays >= 1) {
    return `${totalDays.toFixed(1)} d`;
  } else {
    const hours = Math.floor(totalHours);
    const minutes = totalMinutes % 60;

    let result: string[] = [];
    if (hours > 0) {
      result.push(`${hours} h`);
    }
    if (minutes > 0 || hours === 0) {
      result.push(`${minutes.toFixed(1)} min`);
    }
    return result.join(' ');
  }
}
