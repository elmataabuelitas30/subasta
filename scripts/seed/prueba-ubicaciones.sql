-- Ubicaciones de PRUEBA para los activos «[PRUEBA] …» (no es una migración). Usa el centro de cada ciudad (coordenadas reales de co_places);
-- los niveles de privacidad están repartidos para probar el mapa. Se ejecuta como postgres en el editor SQL de Supabase.
update public.assets a set
  place_id = p.id, department = p.department, location_city = p.city,
  lat = p.lat, lng = p.lng, location_privacy = v.privacy, location_detail = v.detail
from (values
  ('[PRUEBA] Excavadora hidráulica 320',   'Medellín',     'exact',       '[PRUEBA] Patio de prueba, zona industrial'),
  ('[PRUEBA] Retroexcavadora 416',         'Bogotá D.C.',  'approximate', '[PRUEBA] Referencia privada'),
  ('[PRUEBA] Cargador frontal 950',        'Cali',         'city',        '[PRUEBA] Referencia privada'),
  ('[PRUEBA] Volqueta 6x4',                'Barranquilla', 'exact',       '[PRUEBA] Bodega de prueba'),
  ('[PRUEBA] Planta eléctrica 250 kVA',    'Medellín',     'approximate', null),
  ('[PRUEBA] Minicargador Bobcat S650',    'Medellín',     'approximate', null),
  ('[PRUEBA] Compresor de tornillo 75 kW', 'Cali',         'city',        null)
) as v(title, city, privacy, detail)
join public.co_places p on p.city = v.city
where a.title = v.title;
select title, location_city, department, location_privacy, (lat is not null) as has_point from public.assets where title like '[PRUEBA]%' order by title;
