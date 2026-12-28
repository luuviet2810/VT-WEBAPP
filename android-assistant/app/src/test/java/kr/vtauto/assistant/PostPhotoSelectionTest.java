package kr.vtauto.assistant;
import org.junit.Test;
import java.util.Arrays;
import static org.junit.Assert.*;
public class PostPhotoSelectionTest {
 @Test public void excludedPhotosNotSharedAndGuideLast(){
  PostPhotoSelection p=new PostPhotoSelection(4);p.toggle(0);p.toggle(2);
  assertEquals(2,p.count());assertEquals(Arrays.asList("b","d","guide"),p.withGuide(Arrays.asList("a","b","c","d"),"guide"));
  p.toggle(0);assertEquals(Arrays.asList("a","b","d","guide"),p.withGuide(Arrays.asList("a","b","c","d"),"guide"));
  p.toggle(0);p.toggle(1);p.toggle(3);assertEquals(0,p.count());
  try{p.withGuide(Arrays.asList("a","b","c","d"),"guide");fail();}catch(IllegalStateException expected){}
 }
}
