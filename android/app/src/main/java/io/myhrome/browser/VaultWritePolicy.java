package io.myhrome.browser;
import java.util.*;
import java.util.function.*;
final class VaultWritePolicy {
    // All values must be readable (if present) and sealed before any editor is used.
    static Map<String,String> stage(Map<String,String> values,Predicate<String> readable,Function<String,String> encrypt){
        Map<String,String> result=new LinkedHashMap<>();
        try{
            for(String key:values.keySet())if(!readable.test(key))return null;
            for(Map.Entry<String,String> e:values.entrySet()){
                String sealed=encrypt.apply(e.getValue());
                if(sealed==null||!sealed.startsWith("v1:")||sealed.length()<=3)return null;
                result.put(e.getKey(),sealed);
            }
            return result;
        }catch(Exception e){return null;}
    }
}
