const { createClient } = require("@supabase/supabase-js");

function createUsersRepository({ url, serviceRoleKey, table }) {
  const supabase = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  return {
    async findPhoneNumberByEmail(email) {
      const { data, error } = await supabase
        .from(table)
        .select("phone_number")
        .ilike("email", email)
        .maybeSingle();

      if (error) {
        throw new Error(`Supabase users lookup failed: ${error.message}`);
      }
      return data?.phone_number || null;
    }
  };
}

module.exports = { createUsersRepository };

