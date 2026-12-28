package kr.vtauto.assistant;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/** Excluding a photo affects this post only. The source and local draft remain recoverable. */
final class PostPhotoSelection {
    private final boolean[] included;
    PostPhotoSelection(int count){included=new boolean[count];Arrays.fill(included,true);}
    boolean includes(int i){return included[i];}
    void toggle(int i){included[i]=!included[i];}
    int count(){int n=0;for(boolean value:included)if(value)n++;return n;}
    <T> ArrayList<T> withGuide(List<T> photos,T guide){
        if(photos.size()!=included.length||count()==0||guide==null)throw new IllegalStateException("Chọn ít nhất 1 ảnh xe.");
        ArrayList<T> out=new ArrayList<>();for(int i=0;i<included.length;i++)if(included[i])out.add(photos.get(i));out.add(guide);return out;
    }
}
