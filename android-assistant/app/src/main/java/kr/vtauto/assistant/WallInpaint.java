package kr.vtauto.assistant;

/** Conservative flat-wall interpolation. It changes only the supplied rectangle.
 * Refuses edges, texture, abrupt gradients and non-white foreground. */
final class WallInpaint {
    interface Pixels { int get(int x,int y); void set(int x,int y,int value); }
    static boolean safe(Pixels p,int w,int h,int left,int top,int right,int bottom) {
        int rw=right-left,rh=bottom-top;
        if(left<3||top<3||right>w-3||bottom>h-3||rw<8||rh<4||rw>w*.38||rh>h*.085||bottom>h*.32)return false;
        long sum=0;int count=0,max=0;
        int[] samples={p.get(left-1,top-1),p.get(right,top-1),p.get(left-1,bottom),p.get(right,bottom)};
        int center=average(samples);
        // A smooth, dark to medium-light wall is the only supported automatic case.
        if(luma(center)>205)return false;
        for(int x=left-1;x<=right;x+=Math.max(1,rw/24)){
            int a=distance(p.get(x,top-1),center),b=distance(p.get(x,bottom),center);
            sum+=a+b;count+=2;max=Math.max(max,Math.max(a,b));
        }
        for(int y=top-1;y<=bottom;y+=Math.max(1,rh/10)){
            int a=distance(p.get(left-1,y),center),b=distance(p.get(right,y),center);
            sum+=a+b;count+=2;max=Math.max(max,Math.max(a,b));
        }
        if(max>45 || sum>16L*count)return false;
        int lights=0, inspected=0;
        for(int y=top;y<bottom;y+=Math.max(1,rh/20))for(int x=left;x<right;x+=Math.max(1,rw/60)){
            int px=p.get(x,y);inspected++;
            int r=(px>>16)&255,g=(px>>8)&255,b=px&255;
            if(luma(px)>luma(center)+27 && Math.max(r,Math.max(g,b))-Math.min(r,Math.min(g,b))<48)lights++;
        }
        return lights>=Math.max(3,inspected*.025)&&lights<inspected*.78;
    }
    static void fill(Pixels p,int left,int top,int right,int bottom){
        // Read only untouched border pixels. Vertical and horizontal interpolation avoid an artificial flat rectangle.
        for(int y=top;y<bottom;y++){
            double fy=(y-top+1.0)/(bottom-top+1.0);
            int l=p.get(left-1,y),r=p.get(right,y);
            for(int x=left;x<right;x++){
                double fx=(x-left+1.0)/(right-left+1.0);
                int a=mix(p.get(x,top-1),p.get(x,bottom),fy);
                int b=mix(l,r,fx);
                p.set(x,y,mix(a,b,0.35));
            }
        }
    }
    private static int luma(int c){return (((c>>16)&255)*3+((c>>8)&255)*6+(c&255))/10;}
    private static int distance(int a,int b){return Math.max(Math.abs(((a>>16)&255)-((b>>16)&255)),Math.max(Math.abs(((a>>8)&255)-((b>>8)&255)),Math.abs((a&255)-(b&255))));}
    private static int average(int[] a){int r=0,g=0,b=0;for(int c:a){r+=(c>>16)&255;g+=(c>>8)&255;b+=c&255;}return 0xff000000|(r/a.length<<16)|(g/a.length<<8)|b/a.length;}
    private static int mix(int a,int b,double t){int r=(int)Math.round(((a>>16)&255)*(1-t)+((b>>16)&255)*t),g=(int)Math.round(((a>>8)&255)*(1-t)+((b>>8)&255)*t),v=(int)Math.round((a&255)*(1-t)+(b&255)*t);return 0xff000000|(r<<16)|(g<<8)|v;}
}
