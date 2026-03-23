SELECT ta.id, ta.city, ta.hotel_name, 
(SELECT COUNT(*) FROM room_type_counts rtc WHERE rtc.accommodation_id = ta.id) as room_type_count,
(SELECT COUNT(*) FROM room_availability ra WHERE ra.accommodation_id = ta.id) as room_count,
(SELECT COUNT(*) FROM room_assignments ra2 JOIN room_availability ra3 ON ra2.room_availability_id = ra3.id WHERE ra3.accommodation_id = ta.id) as assignment_count
FROM trip_accommodations ta 
WHERE ta.city = 'Medina' 
ORDER BY ta.created_at DESC 
LIMIT 5;
