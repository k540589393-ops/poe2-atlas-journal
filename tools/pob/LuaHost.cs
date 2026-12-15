using System;
using System.Runtime.InteropServices;
using System.IO;
internal class LuaHost {
    [DllImport("lua51.dll", CallingConvention=CallingConvention.Cdecl)] static extern IntPtr luaL_newstate();
    [DllImport("lua51.dll", CallingConvention=CallingConvention.Cdecl)] static extern void luaL_openlibs(IntPtr l);
    [DllImport("lua51.dll", CallingConvention=CallingConvention.Cdecl)] static extern int luaL_loadfile(IntPtr l, string file);
    [DllImport("lua51.dll", CallingConvention=CallingConvention.Cdecl)] static extern int lua_pcall(IntPtr l,int args,int results,int err);
    [DllImport("lua51.dll", CallingConvention=CallingConvention.Cdecl)] static extern IntPtr lua_tolstring(IntPtr l,int idx,IntPtr size);
    [DllImport("lua51.dll", CallingConvention=CallingConvention.Cdecl)] static extern void lua_close(IntPtr l);
    static int Main() {
        var runtime=AppDomain.CurrentDomain.BaseDirectory;
        Directory.SetCurrentDirectory(Path.GetFullPath(Path.Combine(runtime,"..","src")));
        Environment.SetEnvironmentVariable("LUA_PATH",@"../runtime/lua/?.lua;../runtime/lua/?/init.lua;./?.lua");
        Environment.SetEnvironmentVariable("LUA_CPATH",@"../runtime/?.dll");
        Environment.SetEnvironmentVariable("LUA_INIT",null);
        Environment.SetEnvironmentVariable("CI","true");
        IntPtr l=luaL_newstate();
        if(l==IntPtr.Zero)return 1;
        try {
            luaL_openlibs(l);
            if(luaL_loadfile(l,"Atlas.lua")!=0||lua_pcall(l,0,0,0)!=0){
                Console.Error.WriteLine(Marshal.PtrToStringAnsi(lua_tolstring(l,-1,IntPtr.Zero)));
                return 2;
            }
            return 0;
        } finally {lua_close(l);}
    }
}
