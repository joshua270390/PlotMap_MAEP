-- One-time cleanup: plots already marked Available on the map, but their
-- Bookings rows are still Reserved / Booked / Sold. Works for every project.

-- 1) Preview (optional): rows that will change
select b.project_id, p.plot_number, b.customer_name, b.status as booking_status
from bookings b
join plots p on p.project_id = b.project_id and p.id::text = b.plot_id::text
where coalesce(p.status, 'Available') = 'Available'
  and b.status in ('Reserved', 'Booked', 'Sold')
order by b.project_id, p.plot_number;

-- 2) Fix them
update bookings b
set status = 'Available'
from plots p
where p.project_id = b.project_id
  and p.id::text = b.plot_id::text
  and coalesce(p.status, 'Available') = 'Available'
  and b.status in ('Reserved', 'Booked', 'Sold');
