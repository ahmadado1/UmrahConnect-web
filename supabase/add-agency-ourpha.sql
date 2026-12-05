-- "Agence de Voyage Hadj et Oumra Ourpha" (Niamey, Niger). He already created his account and
-- agency himself (Google sign-in, djalil.morou75@gmail.com). This fills in his details.
-- Run the whole file in the Supabase SQL editor. Then verify him in Admin → Agents
-- (Verify → verify anyway): that makes him live and sends the "You are verified" email.

-- 1) What he entered himself (look before it changes)
select a.id, a.business_name, a.owner_name, a.phone, a.email, a.country, a.cities,
       a.office_address, a.description, a.status, a.verified, a.agent_code
from public.agents a
join auth.users u on u.id = coalesce(a.owner_user_id, a.user_id)
where lower(u.email) = 'djalil.morou75@gmail.com';

-- 2) His details
update public.agents a
set business_name       = 'Agence de Voyage Hadj et Oumra Ourpha',
    owner_name          = 'Abdou Djalili Oumarou',
    country             = 'Niger',
    cities              = array['Niamey'],
    phone               = '+227 88 67 11 40',
    whatsapp            = '+227 88 67 11 40',
    email               = 'djalil.morou75@gmail.com',
    office_address      = 'Koubia, route de Tillabéri, Niamey, Niger',
    business_reg_number = 'RCCM NE-NIM-01-2022-A10-03663',
    nationality         = 'Niger',
    description         = 'Agence de voyage Hadj et Oumra spécialisée dans les visas, basée à Koubia, Niamey (route de Tillabéri). '
                          || 'Nous nous occupons de votre visa Oumra et Hadj, et organisons aussi vos voyages. '
                          || 'Immatriculée au Registre du Commerce de Niamey depuis 2022.',
    verification_notes  = 'Details added by admin from documents sent directly. RCCM NE-NIM-01-2022-A10-03663 '
                          || '(Tribunal de Commerce de Niamey, registered 09/09/2022, extract 19/10/2026) is in the name of '
                          || 'MOROU OUDOU Hamza; contact person: Oumarou Abdou Djalili. NIF 93307/P.'
from auth.users u
where u.id = coalesce(a.owner_user_id, a.user_id)
  and lower(u.email) = 'djalil.morou75@gmail.com';

-- 3) Check
select a.business_name, a.agent_code, a.status, a.verified, a.office_address, left(a.description, 60) as about
from public.agents a
join auth.users u on u.id = coalesce(a.owner_user_id, a.user_id)
where lower(u.email) = 'djalil.morou75@gmail.com';
